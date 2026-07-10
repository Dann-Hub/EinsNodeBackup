import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  },
  namespace: 'dashboard',
})
export class DashboardGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(DashboardGateway.name);

  @WebSocketServer()
  server: Server;

  handleConnection(client: Socket) {
    this.logger.log(`Dashboard socket connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Dashboard socket disconnected: ${client.id}`);
  }

  // 1. Fire this when a user's specific data changes
  emitUserUpdate(userId: string) {
    this.logger.log(`Emitting dashboard_updated for user ${userId}`);
    this.server.emit(`dashboard_updated:${userId}`);
  }

  // 2. Fire this when Admin stats change (new member, new payment, etc.)
  emitAdminUpdate() {
    this.logger.log('Emitting admin_dashboard_updated');
    this.server.emit('admin_dashboard_updated');
  }

  // 3. Fire this when public data changes (Announcements, Events)
  emitGlobalUpdate() {
    this.logger.log('Emitting global_dashboard_updated');
    this.server.emit('global_dashboard_updated');
  }
}
