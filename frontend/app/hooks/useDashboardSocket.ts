import { useEffect } from 'react';
import { io, Socket } from 'socket.io-client';

export function useDashboardSocket(
  eventName: string | null,
  onUpdate: () => void,
) {
  useEffect(() => {
    if (!eventName) return;

    const socket: Socket = io(
      `${process.env.NEXT_PUBLIC_BACKEND_API_URL || 'http://localhost:3001'}/dashboard`,
      {
        withCredentials: true,
      },
    );

    socket.on(eventName, () => {
      console.log(
        `⚡ Real-time update packet received for event: ${eventName}`,
      );
      onUpdate();
    });

    return () => {
      socket.disconnect();
    };
  }, [eventName, onUpdate]);
}
