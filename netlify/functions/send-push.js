const admin = require("firebase-admin");

function getAdminApp() {
  if (admin.apps.length > 0) return admin.apps[0];

  const rawEnv = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!rawEnv) {
    throw new Error("متغير البيئة FIREBASE_SERVICE_ACCOUNT غير مضبوط في إعدادات Netlify.");
  }

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(rawEnv);
  } catch (err) {
    serviceAccount = JSON.parse(rawEnv.replace(/\r?\n/g, "\\n"));
  }

  if (serviceAccount.private_key) {
    serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");
  }

  return admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

function collectTokensFromDoc(data, fields) {
  const found = [];
  if (!data) return found;
  for (const f of fields) {
    const val = data[f];
    if (Array.isArray(val)) found.push(...val);
    else if (typeof val === "string" && val.length > 20) found.push(val);
  }
  return found;
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "Method Not Allowed" }) };
  }

  try {
    getAdminApp();
    const db = admin.firestore();
    const bodyData = JSON.parse(event.body || "{}");

    const {
      targetRole = "admin", // "admin" | "student" | "all_students"
      studentId = "",
      title = "🔔 إشعار جديد - نبراس المعرفة",
      body = "لديك تحديث جديد في المنصة",
      url = "/",
    } = bodyData;

    const tokenSet = new Set();
    const cleanupRefs = [];

    if (targetRole === "admin") {
      // 1. مصفوفة أجهزة الأدمن المخصصة
      const devRef = db.collection("admin_devices").doc("main_admin");
      const devSnap = await devRef.get();
      if (devSnap.exists) {
        collectTokensFromDoc(devSnap.data(), ["tokens", "token"]).forEach((t) => tokenSet.add(t));
        cleanupRefs.push({ ref: devRef, field: "tokens" });
      }
      // 2. أيضاً جميع المستخدمين ذوي صلاحية admin كطبقة أمان إضافية
      const adminsSnap = await db.collection("users").where("role", "==", "admin").get();
      adminsSnap.forEach((docSnap) => {
        collectTokensFromDoc(docSnap.data(), ["fcmTokens", "fcmToken"]).forEach((t) => tokenSet.add(t));
        cleanupRefs.push({ ref: docSnap.ref, field: "fcmTokens" });
      });
    } else if (targetRole === "student" && studentId) {
      const chatRef = db.collection("chats").doc(studentId);
      const chatSnap = await chatRef.get();
      if (chatSnap.exists) {
        collectTokensFromDoc(chatSnap.data(), ["studentTokens", "studentToken"]).forEach((t) => tokenSet.add(t));
        cleanupRefs.push({ ref: chatRef, field: "studentTokens" });
      }
      const userRef = db.collection("users").doc(studentId);
      const userSnap = await userRef.get();
      if (userSnap.exists) {
        collectTokensFromDoc(userSnap.data(), ["fcmTokens", "fcmToken"]).forEach((t) => tokenSet.add(t));
        cleanupRefs.push({ ref: userRef, field: "fcmTokens" });
      }
    } else if (targetRole === "all_students") {
      const studentsSnap = await db.collection("users").where("role", "==", "student").get();
      studentsSnap.forEach((docSnap) => {
        collectTokensFromDoc(docSnap.data(), ["fcmTokens", "fcmToken"]).forEach((t) => tokenSet.add(t));
      });
    }

    const tokens = Array.from(tokenSet).filter((t) => typeof t === "string" && t.length > 20);
    if (tokens.length === 0) {
      return {
        statusCode: 200,
        headers: CORS,
        body: JSON.stringify({ ok: true, sent: 0, note: "لا توجد أجهزة مسجلة حالياً." }),
      };
    }

    let totalSuccess = 0;
    let totalFailure = 0;
    const staleTokens = [];

    // الإرسال على دفعات (الحد الأقصى 500 توكن في الطلب الواحد)
    for (let i = 0; i < tokens.length; i += 500) {
      const batch = tokens.slice(i, i + 500);
      const message = {
        tokens: batch,
        notification: {
          title: String(title).slice(0, 120),
          body: String(body).slice(0, 240),
        },
        data: {
          title: String(title).slice(0, 120),
          body: String(body).slice(0, 240),
          studentId: String(studentId),
          targetRole: String(targetRole),
          url: String(url),
          sentAt: String(Date.now()),
        },
        android: {
          priority: "high",
          notification: {
            sound: "default",
            priority: "max",
            defaultVibrateTimings: true,
          },
        },
        webpush: {
          headers: { Urgency: "high", TTL: "86400" },
          fcmOptions: { link: String(url) },
        },
      };

      const res = await admin.messaging().sendEachForMulticast(message);
      totalSuccess += res.successCount;
      totalFailure += res.failureCount;

      res.responses.forEach((r, idx) => {
        if (!r.success && r.error) {
          const code = r.error.code;
          if (
            code === "messaging/registration-token-not-registered" ||
            code === "messaging/invalid-registration-token"
          ) {
            staleTokens.push(batch[idx]);
          }
        }
      });
    }

    // تنظيف التوكنات التالفة تلقائياً
    if (staleTokens.length > 0 && cleanupRefs.length > 0) {
      for (const item of cleanupRefs) {
        await item.ref
          .update({ [item.field]: admin.firestore.FieldValue.arrayRemove(...staleTokens) })
          .catch(() => {});
      }
    }

    return {
      statusCode: 200,
      headers: CORS,
      body: JSON.stringify({
        ok: true,
        sent: totalSuccess,
        failed: totalFailure,
        cleanedStale: staleTokens.length,
      }),
    };
  } catch (err) {
    console.error("send-push error:", err);
    return {
      statusCode: 500,
      headers: CORS,
      body: JSON.stringify({ ok: false, error: err.message }),
    };
  }
};
