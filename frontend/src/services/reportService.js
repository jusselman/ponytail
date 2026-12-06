import axios from 'axios';
import { getToken } from './authService';

const API_URL = 'http://localhost:5000/api';

const authHeaders = async () => ({ Authorization: `Bearer ${await getToken()}` });

// Report something (see components/ReportSheet.jsx for target shapes).
// reason: spam | harassment | sexual | violence | self_harm | copyright | impersonation | other
export const sendReport = async ({ type, id, title, artist, reason, note }) => {
  await axios.post(`${API_URL}/reports`, {
    targetType: type, targetId: id ?? null, title, artist, reason, note: note || null,
  }, { headers: await authHeaders() });
};

// Settings > Report a Problem
export const sendProblemReport = async ({ subject, note }) => {
  await axios.post(`${API_URL}/reports`, { targetType: 'problem', subject, note }, { headers: await authHeaders() });
};
