// Firebase Configuration - TanAnimeID
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-analytics.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, getDoc, updateDoc, onSnapshot, query, where, orderBy, limit, addDoc, serverTimestamp, getDocs } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-storage.js";
import { getMessaging, getToken, onMessage } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-messaging.js";

const firebaseConfig = {
    apiKey: "AIzaSyDo-cJq6NHP41O7heFIJbqez4cxJdW_YJE",
    authDomain: "tananimeid.firebaseapp.com",
    projectId: "tananimeid",
    storageBucket: "tananimeid.firebasestorage.app",
    messagingSenderId: "853243356833",
    appId: "1:853243356833:web:ef6191cb13b1d57fa932e0",
    measurementId: "G-EP8Y0SLSC5"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
const messaging = getMessaging(app);

// Google Provider
const googleProvider = new GoogleAuthProvider();

// Export untuk digunakan di app.js
export {
    app, analytics, auth, db, storage, messaging,
    googleProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword,
    collection, doc, setDoc, getDoc, updateDoc, onSnapshot, query, where, orderBy, limit, addDoc, serverTimestamp, getDocs,
    ref, uploadBytes, getDownloadURL,
    getToken, onMessage
};

console.log("Firebase initialized - TanAnimeID");
