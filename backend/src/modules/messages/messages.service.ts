import { messagesRepository } from './messages.repository';
import { SendMessageDto } from './messages.dto';
import { prisma } from '../../config/prisma';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/AppError';
import { canMessage } from './messages.policy';
import { notifySafe } from '../notifications/notifications.service';

export class MessagesService {
  async getInbox(institutionId: string, userId: string) {
    return messagesRepository.findInbox(institutionId, userId);
  }

  async getConversations(institutionId: string, userId: string) {
    return messagesRepository.getConversations(institutionId, userId);
  }

  async getConversationHistory(institutionId: string, userId: string, otherUserId: string) {
    return messagesRepository.getConversationHistory(institutionId, userId, otherUserId);
  }

  async sendMessage(institutionId: string, senderId: string, data: SendMessageDto, senderRole?: string) {
    // F6: the receiver must be a real user of this same institution, and a
    // user may not message themselves.
    if (data.receiverId === senderId) {
      throw new BadRequestError('You cannot send a message to yourself');
    }

    const receiver = await prisma.user.findFirst({
      where: { id: data.receiverId, institutionId },
      select: { id: true, role: true },
    });
    if (!receiver) {
      throw new NotFoundError('Receiver not found in your institution');
    }

    // B004: enforce who may message whom (see messages.policy.ts).
    const role =
      senderRole ?? (await prisma.user.findFirst({ where: { id: senderId, institutionId }, select: { role: true } }))?.role;
    if (!role || !(await canMessage(institutionId, { id: senderId, role }, { id: receiver.id, role: receiver.role }))) {
      throw new ForbiddenError('You cannot message this person.');
    }

    const message = await messagesRepository.createMessage(institutionId, senderId, data);

    // B014/B107: ring the receiver's bell. Fire-and-forget, so a notification
    // problem never fails the send; one bell item per message (contextId).
    if (message) {
      const senderName = [message.sender?.firstName, message.sender?.lastName].filter(Boolean).join(' ').trim() || 'Someone';
      const text = message.content ?? '';
      notifySafe({
        institutionId,
        type: 'MESSAGE_RECEIVED',
        recipientUserIds: [receiver.id],
        vars: { senderName, preview: text.length > 140 ? `${text.slice(0, 137)}...` : text },
        data: { link: '/messages', senderId },
        contextId: message.id,
      });
    }

    return message;
  }
}

export const messagesService = new MessagesService();
