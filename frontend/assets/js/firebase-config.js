import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAJogOn0m2KNl68GvNIP8UaTvPVWfaC_oo",
  authDomain: "zppsu-lims.firebaseapp.com",
  projectId: "zppsu-lims",
  storageBucket: "zppsu-lims.firebasestorage.app",
  messagingSenderId: "551334572676",
  appId: "1:551334572676:web:ebdc2b0ca0f7ac5a0408d1",
  measurementId: "G-MLLWRKWG61"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);