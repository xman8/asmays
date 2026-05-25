import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBgxL3NABzEx_SKpvVTHU-XR3C9qhU2NrM",
  authDomain: "asmays-d08e1.firebaseapp.com",
  projectId: "asmays-d08e1",
  storageBucket: "asmays-d08e1.firebasestorage.app",
  messagingSenderId: "209211515820",
  appId: "1:209211515820:web:d2ef3b3493754941611009",
  measurementId: "G-1X5BXQCBHR"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export default app;
