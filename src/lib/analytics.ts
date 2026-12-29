import { doc, setDoc, increment, serverTimestamp, getDoc } from 'firebase/firestore';
import { db } from './firebase';

export async function recordPageView() {
  try {
    const isNewSession = !sessionStorage.getItem('session_recorded');
    const hasVisitorId = localStorage.getItem('visitor_id');
    
    let isNewVisitor = false;
    let visitorId = hasVisitorId;
    if (!visitorId) {
      visitorId = 'visitor_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
      localStorage.setItem('visitor_id', visitorId);
      isNewVisitor = true;
    }
    
    const today = new Date();
    // Use local date format YYYY-MM-DD representing Brazilian/Local timeline
    const tzOffset = today.getTimezoneOffset() * 60000;
    const localISOTime = (new Date(today.getTime() - tzOffset)).toISOString().slice(0, 10);
    
    const docRef = doc(db, 'analytics', 'views_counter');
    
    const updates: any = {
      lastViewed: serverTimestamp(),
    };
    
    if (isNewSession) {
      sessionStorage.setItem('session_recorded', 'true');
      updates.totalViews = increment(1);
      updates[`viewsByDay.${localISOTime}`] = increment(1);
    }
    
    if (isNewVisitor) {
      updates.uniqueViews = increment(1);
      updates[`uniqueByDay.${localISOTime}`] = increment(1);
    }
    
    // Only perform write if there's an actual update
    if (isNewSession || isNewVisitor) {
      await setDoc(docRef, updates, { merge: true });
    }
  } catch (error) {
    console.error('Error recording page view:', error);
  }
}

export async function getAnalyticsStats() {
  try {
    const docRef = doc(db, 'analytics', 'views_counter');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return snap.data();
    }
    return {
      totalViews: 0,
      uniqueViews: 0,
      viewsByDay: {},
      uniqueByDay: {}
    };
  } catch (error) {
    console.error('Error fetching analytics:', error);
    return null;
  }
}
