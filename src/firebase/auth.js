import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
} from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, FIREBASE_CONFIGURED } from "./config";

const googleProvider = new GoogleAuthProvider();

// ── Google Sign-In (students) ────────────────────────────────────────────────
export async function loginWithGoogle() {
  const cred = await signInWithPopup(auth, googleProvider);
  // Upsert Firestore profile (create on first login, skip if exists)
  const profileRef = doc(db, "users", cred.user.uid);
  const existing = await getDoc(profileRef);
  let role = "student";
  if (!existing.exists()) {
    await setDoc(profileRef, {
      displayName: cred.user.displayName,
      email:       cred.user.email,
      photoURL:    cred.user.photoURL,
      role:        "student",
      createdAt:   serverTimestamp(),
    });
  } else {
    role = existing.data()?.role === "admin" ? "admin" : "student";
  }
  return {
    uid:      cred.user.uid,
    name:     cred.user.displayName || cred.user.email,
    email:    cred.user.email,
    photoURL: cred.user.photoURL,
    role,
  };
}

// ── Admin sign-in (Firebase Auth + Firestore role verification) ──────────────
export async function loginAdmin(email, password) {
  if (!FIREBASE_CONFIGURED) {
    throw new Error("auth/firebase-not-configured");
  }
  const cleanEmail = String(email || "").trim();
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  const profile = await getUserProfile(cred.user.uid);
  if (profile?.role !== "admin") {
    await signOut(auth);
    const err = new Error("Administrator privileges required.");
    err.code = "auth/unauthorized-role";
    throw err;
  }
  return {
    uid:      cred.user.uid,
    name:     profile.displayName || cred.user.displayName || "Administrator",
    email:    cred.user.email || cleanEmail,
    photoURL: cred.user.photoURL || null,
    role:     "admin",
  };
}

// ── Email/Password sign-in (kept for fallback/demo) ──────────────────────────
export async function loginUser(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

// ── Register ─────────────────────────────────────────────────────────────────
export async function registerUser(email, password, displayName) {
  const cleanEmail = String(email || "").trim();
  const cleanName = String(displayName || "").trim().slice(0, 80);
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  await updateProfile(cred.user, { displayName: cleanName });
  await setDoc(doc(db, "users", cred.user.uid), {
    displayName: cleanName,
    email: cleanEmail,
    role:      "student",
    createdAt: serverTimestamp(),
  });
  return cred.user;
}

// ── Sign out ─────────────────────────────────────────────────────────────────
export async function logoutUser() {
  if (FIREBASE_CONFIGURED) await signOut(auth);
}

// ── Get Firestore profile ─────────────────────────────────────────────────────
export async function getUserProfile(uid) {
  if (!FIREBASE_CONFIGURED) return null;
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}

// ── Auth state observer ───────────────────────────────────────────────────────
export function observeAuth(callback) {
  if (!FIREBASE_CONFIGURED) return () => {};
  return onAuthStateChanged(auth, callback);
}
