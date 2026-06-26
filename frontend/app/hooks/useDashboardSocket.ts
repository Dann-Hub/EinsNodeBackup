import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

export function useDashboardSocket(
    eventName: string | null,
    onUpdate: () => void,
) {
  // 1. Keep a stable reference to the latest callback function
  const savedCallback = useRef(onUpdate);

  // 2. Update the ref whenever the parent passes a new function,
  // but WITHOUT destroying the socket connection
  useEffect(() => {
    savedCallback.current = onUpdate;
  }, [onUpdate]);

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
      // 3. Call the latest function via the ref
      savedCallback.current();
    });

    return () => {
      socket.disconnect();
    };
  }, [eventName]); // <-- FIX: Removed onUpdate from this dependency array!
}