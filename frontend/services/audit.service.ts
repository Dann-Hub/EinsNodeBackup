import axios from 'axios';

const API_URL =
  process.env.NEXT_PUBLIC_BACKEND_API_URL || 'http://localhost:3001';

export const fetchAuditLogs = async () => {
  // Assuming you have an endpoint GET /audit-logs
  const response = await axios.get(`${API_URL}/audit-logs`, {
    withCredentials: true,
  });
  return response.data;
};
