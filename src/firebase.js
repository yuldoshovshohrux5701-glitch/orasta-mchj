import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
    apiKey: "AIzaSyAL6nvbYJoZjKQ3iKLgE8qKHVu80pqUggQ",
    authDomain: "orasta-mchj.firebaseapp.com",
    projectId: "orasta-mchj",
    databaseURL: "https://orasta-mchj-default-rtdb.firebaseio.com",
    storageBucket: "orasta-mchj.appspot.com",
    messagingSenderId: "292182018938",
    appId: "1:292182018938:web:def05c00997c9acf2a64c3",
    measurementId: "G-7KYGHZG7G3"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

export { db, auth };
