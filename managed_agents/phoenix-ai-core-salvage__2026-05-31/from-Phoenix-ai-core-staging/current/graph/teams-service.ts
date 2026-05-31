/**
 * Teams Service
 *
 * Microsoft Teams notifications and channel messaging.
 */

import { GraphClient } from './graph-client';

export interface TeamsMessage {
  id?: string;
  body: {
    content: string;
    contentType: 'text' | 'html';
  };
  from?: {
    user: {
      displayName: string;
      id: string;
    };
  };
  createdDateTime?: string;
  mentions?: {
    id: number;
    mentionText: string;
    mentioned: {
      user: {
        displayName: string;
        id: string;
      };
    };
  }[];
}

export interface TeamsChannel {
  id: string;
  displayName: string;
  description?: string;
  webUrl?: string;
}

interface GraphTeam {
  id: string;
  displayName: string;
  description?: string;
}

interface GraphChannel {
  id: string;
  displayName: string;
  description?: string;
  webUrl?: string;
}

interface GraphChatMessage {
  id: string;
  body: {
    content: string;
    contentType: string;
  };
  from?: {
    user: {
      displayName: string;
      id: string;
    };
  };
  createdDateTime: string;
  mentions?: {
    id: number;
    mentionText: string;
    mentioned: {
      user: {
        displayName: string;
        id: string;
      };
    };
  }[];
}

/**
 * Teams Service using Microsoft Graph
 */
export class TeamsService {
  private client: GraphClient;

  constructor(client: GraphClient) {
    this.client = client;
  }

  /**
   * Get all teams the app has access to
   */
  async getTeams(): Promise<{ id: string; displayName: string }[]> {
    const response = await this.client.get<{ value: GraphTeam[] }>('/teams');
    return response.value.map(t => ({
      id: t.id,
      displayName: t.displayName,
    }));
  }

  /**
   * Get channels in a team
   */
  async getChannels(teamId: string): Promise<TeamsChannel[]> {
    const response = await this.client.get<{ value: GraphChannel[] }>(
      `/teams/${teamId}/channels`
    );
    return response.value.map(c => ({
      id: c.id,
      displayName: c.displayName,
      description: c.description,
      webUrl: c.webUrl,
    }));
  }

  /**
   * Send message to a channel
   */
  async sendChannelMessage(
    teamId: string,
    channelId: string,
    message: string,
    isHtml = false
  ): Promise<TeamsMessage> {
    const sent = await this.client.post<GraphChatMessage>(
      `/teams/${teamId}/channels/${channelId}/messages`,
      {
        body: {
          contentType: isHtml ? 'html' : 'text',
          content: message,
        },
      }
    );

    return this.mapMessage(sent);
  }

  /**
   * Send message with @mentions
   */
  async sendMessageWithMention(
    teamId: string,
    channelId: string,
    message: string,
    mentions: { userId: string; displayName: string }[]
  ): Promise<TeamsMessage> {
    // Build the mentions array for Graph API
    const graphMentions = mentions.map((m, index) => ({
      id: index,
      mentionText: m.displayName,
      mentioned: {
        user: {
          displayName: m.displayName,
          id: m.userId,
        },
      },
    }));

    // Replace @displayName in message with proper mention tags
    let content = message;
    mentions.forEach((m, index) => {
      content = content.replace(
        `@${m.displayName}`,
        `<at id="${index}">${m.displayName}</at>`
      );
    });

    const sent = await this.client.post<GraphChatMessage>(
      `/teams/${teamId}/channels/${channelId}/messages`,
      {
        body: {
          contentType: 'html',
          content,
        },
        mentions: graphMentions,
      }
    );

    return this.mapMessage(sent);
  }

  /**
   * Reply to a message thread
   */
  async replyToMessage(
    teamId: string,
    channelId: string,
    messageId: string,
    reply: string
  ): Promise<TeamsMessage> {
    const sent = await this.client.post<GraphChatMessage>(
      `/teams/${teamId}/channels/${channelId}/messages/${messageId}/replies`,
      {
        body: {
          contentType: 'text',
          content: reply,
        },
      }
    );

    return this.mapMessage(sent);
  }

  /**
   * Get recent messages from a channel
   */
  async getChannelMessages(
    teamId: string,
    channelId: string,
    limit = 20
  ): Promise<TeamsMessage[]> {
    const response = await this.client.get<{ value: GraphChatMessage[] }>(
      `/teams/${teamId}/channels/${channelId}/messages?$top=${limit}`
    );

    return response.value.map(m => this.mapMessage(m));
  }

  /**
   * Send an Adaptive Card to a channel
   */
  async sendAdaptiveCard(
    teamId: string,
    channelId: string,
    card: Record<string, unknown>
  ): Promise<TeamsMessage> {
    const sent = await this.client.post<GraphChatMessage>(
      `/teams/${teamId}/channels/${channelId}/messages`,
      {
        body: {
          contentType: 'html',
          content: '<attachment id="adaptiveCard"></attachment>',
        },
        attachments: [
          {
            id: 'adaptiveCard',
            contentType: 'application/vnd.microsoft.card.adaptive',
            content: JSON.stringify(card),
          },
        ],
      }
    );

    return this.mapMessage(sent);
  }

  /**
   * Create a notification card for job updates
   */
  createJobNotificationCard(
    title: string,
    jobNumber: string,
    customerName: string,
    status: string,
    technicianName: string,
    address: string
  ): Record<string, unknown> {
    return {
      type: 'AdaptiveCard',
      $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
      version: '1.4',
      body: [
        {
          type: 'TextBlock',
          text: title,
          weight: 'Bolder',
          size: 'Large',
        },
        {
          type: 'FactSet',
          facts: [
            { title: 'Job #', value: jobNumber },
            { title: 'Customer', value: customerName },
            { title: 'Status', value: status },
            { title: 'Technician', value: technicianName },
            { title: 'Address', value: address },
          ],
        },
      ],
      actions: [
        {
          type: 'Action.OpenUrl',
          title: 'View in ServiceTitan',
          url: `https://go.servicetitan.com/Job/${jobNumber}`,
        },
      ],
    };
  }

  /**
   * Map Graph message to TeamsMessage
   */
  private mapMessage(message: GraphChatMessage): TeamsMessage {
    return {
      id: message.id,
      body: {
        content: message.body.content,
        contentType: message.body.contentType as 'text' | 'html',
      },
      from: message.from,
      createdDateTime: message.createdDateTime,
      mentions: message.mentions,
    };
  }
}
