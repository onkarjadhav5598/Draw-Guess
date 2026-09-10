import { useRef } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_URL } from '../config';

let socketInstance = null;

export function getSocket() {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
}

export function useSocket() {
  const ref = useRef(null);
  if (!ref.current) {
    ref.current = getSocket();
  }
  return ref.current;
}
