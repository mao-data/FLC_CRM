// Firebase configuration for Freelancer CRM
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAnalytics } from 'firebase/analytics';

// Firebase configuration object
const firebaseConfig = {
  apiKey: "AIzaSyCk-MJzCbjI2BiIKLgD1nn-49ZgBvA-Ywc",
  authDomain: "freelancer-crm-796e7.firebaseapp.com",
  projectId: "freelancer-crm-796e7",
  storageBucket: "freelancer-crm-796e7.firebasestorage.app",
  messagingSenderId: "70270289654",
  appId: "1:70270289654:web:3620e3d371d97731d90ed7",
  measurementId: "G-HHZ0MN6ZGF"
};

// Initialize Firebase app
const app = initializeApp(firebaseConfig);

// Initialize Firebase services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const analytics = getAnalytics(app);

// Export the app instance as default
export default app;