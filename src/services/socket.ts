import { io, Socket } from 'socket.io-client';
import { SOCKET_BASE_URL } from './api';

export function createCommandSocket(token: string): Socket {
  return io(SOCKET_BASE_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
  });
}
