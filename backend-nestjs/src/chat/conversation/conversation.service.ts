import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, Repository } from "typeorm";

import { ConversationEntity } from "./entities/conversation.entity";
import {
  activeSuspension,
  ConversationParticipantEntity,
  suspensionEnd,
} from "./entities/conversation-participant.entity";

export interface DirectSuspensionStatus {
  conversationId: number;
  /** I can't send until then (set by the other person). */
  mySuspendedUntil: Date | null;
  /** I suspended the other person until then. */
  theirSuspendedUntil: Date | null;
}

import { UsersEntity } from "@/auth/entities/auth.entity";
import { CreateConversationDto } from "./dto/create-conversation.dto";
import { AuthService } from "@/auth/auth.service";

export interface SidebarItem {
  conversationId: number;
  type: "DIRECT" | "GROUP";
  userId: number | null;
  fullName?: string;
  publicId?: string;
  isEmailVerified?: boolean;
  name?: string;
  description?: string | null;
  memberCount?: number;
  myRole?: string;
  isDeactivated?: boolean;
  lastMessage: string | null;
  lastMessageAt: Date | null;
  lastMessageSenderId: number | null;
  lastMessageSenderName: string | null;
  lastMessageType: string | null;
  unreadCount: number;
  updatedAt: Date;
}

@Injectable()
export class ConversationService {
  constructor(
    @InjectRepository(ConversationEntity)
    private readonly conversationRepository: Repository<ConversationEntity>,

    @InjectRepository(ConversationParticipantEntity)
    private readonly participantRepository: Repository<ConversationParticipantEntity>,

    @InjectRepository(UsersEntity)
    private readonly usersRepository: Repository<UsersEntity>,

    private readonly dataSource: DataSource,

    private readonly authService: AuthService,
  ) { }

  /**
   * Create a DIRECT conversation or return the existing one.
   *
   * The directKey guarantees that:
   *
   * 1:2 === 2:1
   *
   * Therefore two users can only have one direct conversation.
   */
  async createOrGetDirectConversation(
    currentUserId: number,
    dto: CreateConversationDto,
  ) {
    const userId = Number(currentUserId);
    const targetUserId = Number(dto.userId);

    if (!Number.isInteger(userId) || userId < 1) {
      throw new BadRequestException("Invalid authenticated user ID.");
    }

    if (!Number.isInteger(targetUserId) || targetUserId < 1) {
      throw new BadRequestException("Invalid target user ID.");
    }

    if (userId === targetUserId) {
      throw new BadRequestException(
        "You cannot create a conversation with yourself.",
      );
    }

    const targetUser = await this.usersRepository.findOne({
      where: {
        userId: targetUserId,
      },
    });

    if (!targetUser || targetUser.isDeactivated) {
      throw new NotFoundException("User not found.");
    }

    if (await this.authService.IsDeactivated(userId)) {
      throw new BadRequestException(
        "Your account is deactivated. Activate it to start chats.",
      );
    }

    if (
      await this.authService.IsBlockedEitherWay(
        userId,
        targetUserId,
      )
    ) {
      throw new BadRequestException(
        "You can't message this person.",
      );
    }

    const directKey =
      userId < targetUserId
        ? `${userId}:${targetUserId}`
        : `${targetUserId}:${userId}`;

    /*
     * First check whether the conversation already exists.
     */
    const existingConversation =
      await this.conversationRepository.findOne({
        where: {
          directKey,
        },
      });

    if (existingConversation) {
      await this.ensureParticipants(
        existingConversation.conversationId,
        userId,
        targetUserId,
      );

      return {
        conversationId: existingConversation.conversationId,
        type: existingConversation.type,
        isNew: false,
      };
    }

    /*
     * Create conversation + participants atomically.
     */
    try {
      const conversationId = await this.dataSource.transaction(
        async (manager) => {
          const conversationRepository =
            manager.getRepository(ConversationEntity);

          const participantRepository =
            manager.getRepository(ConversationParticipantEntity);

          const conversation = conversationRepository.create({
            type: "DIRECT",
            name: null,
            directKey,
          });

          const savedConversation =
            await conversationRepository.save(conversation);

          const participants = participantRepository.create([
            {
              conversationId: savedConversation.conversationId,
              userId,
            },
            {
              conversationId: savedConversation.conversationId,
              userId: targetUserId,
            },
          ]);

          await participantRepository.save(participants);

          return savedConversation.conversationId;
        },
      );

      return {
        conversationId,
        type: "DIRECT" as const,
        isNew: true,
      };
    } catch (error: any) {
      /*
       * PostgreSQL unique constraint violation.
       *
       * This can happen when two requests try to create the same
       * conversation at exactly the same time.
       */
      if (error?.code === "23505") {
        const existingConversation =
          await this.conversationRepository.findOne({
            where: {
              directKey,
            },
          });

        if (existingConversation) {
          return {
            conversationId: existingConversation.conversationId,
            type: existingConversation.type,
            isNew: false,
          };
        }
      }

      throw error;
    }
  }

  /**
   * Make sure both users belong to the conversation.
   */
  async ensureParticipants(
    conversationId: number,
    userId: number,
    targetUserId: number,
  ) {
    const conversation =
      await this.conversationRepository.findOne({
        where: {
          conversationId,
        },
      });

    if (!conversation) {
      throw new NotFoundException("Conversation not found.");
    }

    const existingParticipants =
      await this.participantRepository.find({
        where: {
          conversationId,
        },
      });

    const existingUserIds = new Set(
      existingParticipants.map(
        (participant) => participant.userId,
      ),
    );

    const missingUserIds = [
      userId,
      targetUserId,
    ].filter(
      (id) => !existingUserIds.has(id),
    );

    if (missingUserIds.length === 0) {
      return;
    }

    const newParticipants =
      this.participantRepository.create(
        missingUserIds.map((missingUserId) => ({
          conversationId,
          userId: missingUserId,
        })),
      );

    await this.participantRepository.save(
      newParticipants,
    );
  }

  /**
   * Get a conversation only if the current user belongs to it.
   */
  async getConversationForUser(
    conversationId: number,
    userId: number,
  ): Promise<ConversationEntity> {
    if (
      conversationId === undefined ||
      conversationId === null ||
      !Number.isFinite(Number(conversationId))
    ) {
      throw new BadRequestException(
        "conversationId is required.",
      );
    }

    if (
      userId === undefined ||
      userId === null ||
      !Number.isFinite(Number(userId))
    ) {
      throw new BadRequestException(
        "Authenticated user ID is required.",
      );
    }

    const participant =
      await this.participantRepository.findOne({
        where: {
          conversationId: Number(conversationId),
          userId: Number(userId),
        },
        relations: {
          conversation: true,
        },
      });

    if (!participant) {
      throw new NotFoundException(
        "Conversation not found.",
      );
    }

    if (!participant.conversation) {
      throw new NotFoundException(
        "Conversation not found.",
      );
    }

    return participant.conversation;
  }

  /**
   * Return all conversations (direct + group)
   * belonging to the current user, newest first.
   *
   * Batched: a fixed number of queries however many
   * chats the user has.
   */
  async getUserConversations(userId: number) {
    const currentUserId = Number(userId);

    if (
      !Number.isInteger(currentUserId) ||
      currentUserId < 1
    ) {
      throw new BadRequestException(
        "Authenticated user ID is required.",
      );
    }

    const conversations = await this.buildSidebarItems(
      `p."userId" = $1 AND p."isHidden" = false`,
      [currentUserId],
    );

    const items = conversations.map((entry) => entry.item);

    items.sort((a, b) => {
      const dateA = new Date(
        a.lastMessageAt ?? a.updatedAt,
      ).getTime();

      const dateB = new Date(
        b.lastMessageAt ?? b.updatedAt,
      ).getTime();

      return dateB - dateA;
    });

    return items;
  }

  /**
   * Get participants of a conversation.
   */
  async getParticipants(
    conversationId: number,
    userId: number,
  ) {
    await this.getConversationForUser(
      conversationId,
      userId,
    );

    return await this.participantRepository.find({
      where: {
        conversationId: Number(conversationId),
      },
      relations: {
        user: true,
      },
    });
  }

  /**
   * All participant user IDs (no membership check).
   */
  async getParticipantIds(
    conversationId: number,
  ): Promise<number[]> {
    const rows =
      await this.participantRepository.find({
        where: {
          conversationId: Number(conversationId),
        },
        select: {
          userId: true,
        },
      });

    return rows.map((row) => Number(row.userId));
  }

  /**
   * One sidebar row, as seen by `forUserId`.
   *
   * DIRECT: describes the other user.
   * GROUP:  describes the group.
   */
  async getSidebarItem(
    conversationId: number,
    forUserId: number,
  ): Promise<SidebarItem | null> {
    const [entry] = await this.buildSidebarItems(
      `p."conversationId" = $1 AND p."userId" = $2 AND p."isHidden" = false`,
      [Number(conversationId), Number(forUserId)],
    );

    return entry?.item ?? null;
  }

  /**
   * Every member's sidebar row for one conversation
   * (after a new message etc.), in one go.
   */
  async getSidebarItemsForConversation(
    conversationId: number,
  ): Promise<Map<number, SidebarItem>> {
    const entries = await this.buildSidebarItems(
      `p."conversationId" = $1 AND p."isHidden" = false`,
      [Number(conversationId)],
    );

    return new Map(
      entries.map((entry) => [entry.viewerId, entry.item]),
    );
  }

  /**
   * Sidebar rows for the participant rows matching
   * `where` (on alias p). 3 queries in total:
   *
   * 1. each row's last message visible to that viewer
   *    (clearedAt, "delete for me", ignored senders),
   * 2. the conversations,
   * 3. their members (only the fields shown).
   */
  private async buildSidebarItems(
    where: string,
    params: unknown[],
  ): Promise<Array<{ viewerId: number; item: SidebarItem }>> {
    const rows: Array<{
      conversationId: number;
      viewerId: number;
      unreadCount: number;
      role: string | null;
      messageId: number | null;
      senderId: number | null;
      message: string | null;
      type: string | null;
      isDeleted: boolean | null;
      createdAt: Date | null;
    }> = await this.dataSource.query(
      `
        SELECT
          p."conversationId",
          p."userId" AS "viewerId",
          p."unreadCount",
          p."role",
          lm."messageId",
          lm."senderId",
          lm."message",
          lm."type",
          lm."isDeleted",
          lm."createdAt"
        FROM "conversation_participants" p
        LEFT JOIN LATERAL (
          SELECT m."messageId", m."senderId", m."message",
                 m."type", m."isDeleted", m."createdAt"
          FROM "chat_messages" m
          WHERE m."conversationId" = p."conversationId"
            AND (p."clearedAt" IS NULL OR m."createdAt" > p."clearedAt")
            AND NOT (m."isIgnored" = true AND m."senderId" <> p."userId")
            AND NOT EXISTS (
              SELECT 1 FROM "message_hidden" h
              WHERE h."messageId" = m."messageId"
                AND h."userId" = p."userId"
            )
          ORDER BY m."createdAt" DESC, m."messageId" DESC
          LIMIT 1
        ) lm ON true
        WHERE ${where}
      `,
      params,
    );

    if (rows.length === 0) {
      return [];
    }

    const conversationIds = [
      ...new Set(rows.map((row) => Number(row.conversationId))),
    ];

    const [conversations, members] = await Promise.all([
      this.conversationRepository.find({
        where: { conversationId: In(conversationIds) },
      }),
      this.participantRepository.find({
        where: { conversationId: In(conversationIds) },
        relations: { user: true },
        select: {
          id: true,
          conversationId: true,
          userId: true,
          user: {
            userId: true,
            fullName: true,
            publicId: true,
            isEmailVerified: true,
            isDeactivated: true,
          },
        },
      }),
    ]);

    const conversationById = new Map(
      conversations.map((conversation) => [
        Number(conversation.conversationId),
        conversation,
      ]),
    );

    const membersByConversation = new Map<
      number,
      ConversationParticipantEntity[]
    >();

    for (const member of members) {
      const list =
        membersByConversation.get(Number(member.conversationId)) ?? [];
      list.push(member);
      membersByConversation.set(Number(member.conversationId), list);
    }

    const result: Array<{ viewerId: number; item: SidebarItem }> = [];

    for (const row of rows) {
      const conversationId = Number(row.conversationId);
      const viewerId = Number(row.viewerId);
      const conversation = conversationById.get(conversationId);
      const participants = membersByConversation.get(conversationId) ?? [];

      if (!conversation) {
        continue;
      }

      const hasLast = row.messageId !== null;

      const lastSender = hasLast
        ? participants.find(
            (participant) =>
              Number(participant.userId) === Number(row.senderId),
          )?.user
        : undefined;

      const base = {
        conversationId,
        lastMessage: hasLast
          ? row.isDeleted
            ? "Message deleted"
            : row.message
          : null,
        lastMessageAt: hasLast ? row.createdAt : null,
        lastMessageSenderId: hasLast ? Number(row.senderId) : null,
        lastMessageSenderName: lastSender?.fullName ?? null,
        lastMessageType: hasLast ? row.type : null,
        unreadCount: Number(row.unreadCount ?? 0),
        updatedAt: conversation.updatedAt,
      };

      if (conversation.type === "GROUP") {
        result.push({
          viewerId,
          item: {
            ...base,
            type: "GROUP",
            userId: null,
            name: conversation.name ?? "Group",
            description: conversation.description ?? null,
            memberCount: participants.length,
            myRole: row.role ?? "MEMBER",
          },
        });

        continue;
      }

      const other = participants.find(
        (participant) => Number(participant.userId) !== viewerId,
      );

      if (!other?.user) {
        continue;
      }

      result.push({
        viewerId,
        item: {
          ...base,
          type: "DIRECT",
          userId: other.user.userId,
          fullName: other.user.fullName,
          publicId: other.user.publicId,
          isEmailVerified: other.user.isEmailVerified,
          isDeactivated: Boolean(other.user.isDeactivated),
        },
      });
    }

    return result;
  }

  /**
   * "Delete chat" for one user. Other members keep
   * their full history; this user sees only what is
   * sent after now, and the chat leaves their
   * sidebar until then.
   */
  async deleteChatForMe(
    userId: number,
    conversationId: number,
  ) {
    const participant =
      await this.participantRepository.findOne({
        where: {
          conversationId: Number(conversationId),
          userId: Number(userId),
        },
      });

    if (!participant) {
      throw new NotFoundException(
        "Conversation not found.",
      );
    }

    participant.clearedAt = new Date();
    participant.isHidden = true;
    participant.unreadCount = 0;

    await this.participantRepository.save(
      participant,
    );

    return { success: true, conversationId: Number(conversationId) };
  }

  async deleteAllChatsForMe(userId: number) {
    const result =
      await this.participantRepository.update(
        { userId: Number(userId) },
        {
          clearedAt: new Date(),
          isHidden: true,
          unreadCount: 0,
        },
      );

    return { success: true, deleted: result.affected ?? 0 };
  }

  async markConversationAsRead(
    conversationId: number,
    userId: number,
  ) {
    const participant =
      await this.participantRepository.findOne({
        where: {
          conversation: {
            conversationId,
          },
          user: {
            userId,
          },
        },
      });

    if (!participant) {
      throw new NotFoundException(
        "Conversation participant not found.",
      );
    }

    participant.unreadCount = 0;

    await this.participantRepository.save(
      participant,
    );

    return participant;
  }

  /* ==========================================================
     DIRECT-CHAT SUSPENSION
  ========================================================== */

  private async loadDirectPair(
    conversationId: number,
    userId: number,
  ) {
    const conversation =
      await this.getConversationForUser(
        conversationId,
        userId,
      );

    if (conversation.type !== "DIRECT") {
      throw new BadRequestException(
        "Use the group tools to suspend group members.",
      );
    }

    const participants =
      await this.participantRepository.find({
        where: {
          conversationId: conversation.conversationId,
        },
      });

    const me = participants.find(
      (participant) =>
        Number(participant.userId) === Number(userId),
    );

    const other = participants.find(
      (participant) =>
        Number(participant.userId) !== Number(userId),
    );

    if (!me || !other) {
      throw new NotFoundException(
        "Conversation not found.",
      );
    }

    return { conversation, me, other };
  }

  private toSuspensionStatus(
    conversationId: number,
    me: ConversationParticipantEntity,
    other: ConversationParticipantEntity,
  ): DirectSuspensionStatus {
    return {
      conversationId: Number(conversationId),
      mySuspendedUntil: activeSuspension(me),
      theirSuspendedUntil: activeSuspension(other),
    };
  }

  async getDirectSuspension(
    conversationId: number,
    userId: number,
  ) {
    const { conversation, me, other } =
      await this.loadDirectPair(conversationId, userId);

    return {
      ...this.toSuspensionStatus(
        conversation.conversationId,
        me,
        other,
      ),
      otherUserId: Number(other.userId),
    };
  }

  /**
   * Stop the other person in a direct chat from
   * messaging me for a while (null / 0 = until
   * lifted).
   */
  async suspendDirect(
    conversationId: number,
    userId: number,
    durationMinutes: unknown,
  ) {
    const until = suspensionEnd(durationMinutes);

    if (Number.isNaN(until.getTime())) {
      throw new BadRequestException(
        "Choose a valid suspension length.",
      );
    }

    const { conversation, me, other } =
      await this.loadDirectPair(conversationId, userId);

    other.suspendedUntil = until;
    other.suspendedById = Number(userId);

    await this.participantRepository.save(other);

    return {
      ...this.toSuspensionStatus(
        conversation.conversationId,
        me,
        other,
      ),
      otherUserId: Number(other.userId),
    };
  }

  /**
   * Only the person who suspended can lift it.
   */
  async unsuspendDirect(
    conversationId: number,
    userId: number,
  ) {
    const { conversation, me, other } =
      await this.loadDirectPair(conversationId, userId);

    const wasActive = Boolean(activeSuspension(other));

    if (wasActive) {
      if (
        other.suspendedById !== null &&
        Number(other.suspendedById) !== Number(userId)
      ) {
        throw new BadRequestException(
          "You can't lift this suspension.",
        );
      }

      other.suspendedUntil = null;
      other.suspendedById = null;

      await this.participantRepository.save(other);
    }

    return {
      ...this.toSuspensionStatus(
        conversation.conversationId,
        me,
        other,
      ),
      otherUserId: Number(other.userId),
      changed: wasActive,
    };
  }
}
