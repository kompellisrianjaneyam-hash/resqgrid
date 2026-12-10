"use client";

import { getApp, getApps, initializeApp } from "firebase/app";
import type { FirebaseApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut } from "firebase/auth";
import type { Auth } from "firebase/auth";
import { getFirebaseClientConfig } from "./config";

export function isFirebaseClientConfigured(): boolean {
  return getFirebaseClientConfig() !== null;
}

export function getFirebaseClientApp(): FirebaseApp | null {
  const config = getFirebaseClientConfig();
  if (!config) return null;
  return getApps().length > 0 ? getApp() : initializeApp(config);
}

export function getFirebaseClientAuth(): Auth | null {
  const app = getFirebaseClientApp();
  if (!app) return null;
  return getAuth(app);
}

export async function signInCoordinator(email: string, password: string) {
  const auth = getFirebaseClientAuth();
  if (!auth) {
    throw new Error(
      "Firebase client is not configured. Supply NEXT_PUBLIC_FIREBASE_* environment variables."
    );
  }
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signOutCoordinator() {
  const auth = getFirebaseClientAuth();
  if (!auth) return;
  await signOut(auth);
}
