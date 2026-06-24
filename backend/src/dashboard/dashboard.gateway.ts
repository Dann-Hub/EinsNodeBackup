import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  },
  namespace: 'dashboard',
})
export class DashboardGateway {
  @WebSocketServer()
  server: Server;

  // 1. Fire this when a user's specific data changes
  emitUserUpdate(userId: string) {
    this.server.emit(`dashboard_updated:${userId}`);
  }

  // 2. Fire this when Admin stats change (new member, new payment, etc.)
  emitAdminUpdate() {
    this.server.emit('admin_dashboard_updated');
  }

  // 3. Fire this when public data changes (Announcements, Events)
  emitGlobalUpdate() {
    this.server.emit('global_dashboard_updated');
  }
}
