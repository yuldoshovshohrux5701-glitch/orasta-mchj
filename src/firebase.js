import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
    apiKey: "AIzaSyCJIWJSux81HJcF9HPsyRHOvgVm334vw3k",
    authDomain: "orasta-mchj-3c298.firebaseapp.com",
    projectId: "orasta-mchj-3c298",
    databaseURL: "https://orasta-mchj-3c298-default-rtdb.firebaseio.com",
    storageBucket: "orasta-mchj-3c298.firebasestorage.app",
    messagingSenderId: "420798615870",
    appId: "1:420798615870:web:10f5a134d42324fd525c6f",
    measurementId: "G-BG3JZCSLP6"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

export { db, auth };
