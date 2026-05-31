/**
 * Email Service
 *
 * Email triage, categorization, and response drafting using Microsoft Graph.
 */

import { GraphClient } from './graph-client';

export interface Email {
  id: string;
  subject: string;
  from: {
    name: string;
    email: string;
  };
  toRecipients: { name: string; email: string }[];
  body: {
    content: string;
    contentType: 'text' | 'html';
  };
  receivedDateTime: string;
  isRead: boolean;
  importance: 'low' | 'normal' | 'high';
  categories: string[];
  hasAttachments: boolean;
  conversationId?: string;
}

export interface EmailFilter {
  unreadOnly?: boolean;
  fromAddress?: string;
  subject?: string;
  receivedAfter?: Date;
  receivedBefore?: Date;
  importance?: 'low' | 'normal' | 'high';
  top?: number;
}

export type EmailCategory =
  | 'actionable'
  | 'fyi'
  | 'follow-up'
  | 'blocked'
  | 'customer-request'
  | 'vendor'
  | 'internal';

interface GraphMailResponse {
  value: GraphEmail[];
  '@odata.nextLink'?: string;
}

interface GraphEmail {
  id: string;
  subject: string;
  from: {
    emailAddress: {
      name: string;
      address: string;
    };
  };
  toRecipients: {
    emailAddress: {
      name: string;
      address: string;
    };
  }[];
  body: {
    content: string;
    contentType: string;
  };
  receivedDateTime: string;
  isRead: boolean;
  importance: string;
  categories: string[];
  hasAttachments: boolean;
  conversationId?: string;
}

/**
 * Email Service using Microsoft Graph
 */
export class EmailService {
  private client: GraphClient;
  private userEmail: string;

  constructor(client: GraphClient, userEmail: string) {
    this.client = client;
    this.userEmail = userEmail;
  }

  /**
   * Get inbox emails with optional filters
   */
  async getInbox(filter: EmailFilter = {}): Promise<Email[]> {
    const queryParts: string[] = [];

    if (filter.unreadOnly) {
      queryParts.push('isRead eq false');
    }
    if (filter.fromAddress) {
      queryParts.push(`from/emailAddress/address eq '${filter.fromAddress}'`);
    }
    if (filter.receivedAfter) {
      queryParts.push(`receivedDateTime ge ${filter.receivedAfter.toISOString()}`);
    }
    if (filter.receivedBefore) {
      queryParts.push(`receivedDateTime le ${filter.receivedBefore.toISOString()}`);
    }
    if (filter.importance) {
      queryParts.push(`importance eq '${filter.importance}'`);
    }

    let endpoint = `/users/${this.userEmail}/mailFolders/inbox/messages`;
    const params: string[] = [];

    if (queryParts.length > 0) {
      params.push(`$filter=${queryParts.join(' and ')}`);
    }
    if (filter.top) {
      params.push(`$top=${filter.top}`);
    }

    params.push('$orderby=receivedDateTime desc');

    if (params.length > 0) {
      endpoint += `?${params.join('&')}`;
    }

    const response = await this.client.get<GraphMailResponse>(endpoint);
    return this.mapEmails(response.value);
  }

  /**
   * Get unread emails
   */
  async getUnreadEmails(limit = 20): Promise<Email[]> {
    return this.getInbox({ unreadOnly: true, top: limit });
  }

  /**
   * Get a specific email by ID
   */
  async getEmail(emailId: string): Promise<Email> {
    const email = await this.client.get<GraphEmail>(
      `/users/${this.userEmail}/messages/${emailId}`
    );
    return this.mapEmail(email);
  }

  /**
   * Mark email as read
   */
  async markAsRead(emailId: string): Promise<void> {
    await this.client.patch(
      `/users/${this.userEmail}/messages/${emailId}`,
      { isRead: true }
    );
  }

  /**
   * Move email to folder
   */
  async moveToFolder(emailId: string, folderId: string): Promise<void> {
    await this.client.post(
      `/users/${this.userEmail}/messages/${emailId}/move`,
      { destinationId: folderId }
    );
  }

  /**
   * Categorize email
   */
  async categorize(emailId: string, categories: string[]): Promise<void> {
    await this.client.patch(
      `/users/${this.userEmail}/messages/${emailId}`,
      { categories }
    );
  }

  /**
   * Create draft reply
   */
  async createReply(emailId: string, body: string): Promise<Email> {
    const reply = await this.client.post<GraphEmail>(
      `/users/${this.userEmail}/messages/${emailId}/createReply`,
      {}
    );

    // Update the reply with the body
    const updated = await this.client.patch<GraphEmail>(
      `/users/${this.userEmail}/messages/${reply.id}`,
      {
        body: {
          contentType: 'html',
          content: body,
        },
      }
    );

    return this.mapEmail(updated);
  }

  /**
   * Send email
   */
  async send(
    to: string[],
    subject: string,
    body: string,
    isHtml = true
  ): Promise<void> {
    await this.client.post(
      `/users/${this.userEmail}/sendMail`,
      {
        message: {
          subject,
          body: {
            contentType: isHtml ? 'html' : 'text',
            content: body,
          },
          toRecipients: to.map(email => ({
            emailAddress: { address: email },
          })),
        },
      }
    );
  }

  /**
   * Get mail folders
   */
  async getFolders(): Promise<{ id: string; displayName: string }[]> {
    const response = await this.client.get<{
      value: { id: string; displayName: string }[];
    }>(`/users/${this.userEmail}/mailFolders`);
    return response.value;
  }

  /**
   * Map Graph email to our Email type
   */
  private mapEmail(email: GraphEmail): Email {
    return {
      id: email.id,
      subject: email.subject,
      from: {
        name: email.from.emailAddress.name,
        email: email.from.emailAddress.address,
      },
      toRecipients: email.toRecipients.map(r => ({
        name: r.emailAddress.name,
        email: r.emailAddress.address,
      })),
      body: {
        content: email.body.content,
        contentType: email.body.contentType as 'text' | 'html',
      },
      receivedDateTime: email.receivedDateTime,
      isRead: email.isRead,
      importance: email.importance as 'low' | 'normal' | 'high',
      categories: email.categories,
      hasAttachments: email.hasAttachments,
      conversationId: email.conversationId,
    };
  }

  /**
   * Map array of Graph emails
   */
  private mapEmails(emails: GraphEmail[]): Email[] {
    return emails.map(e => this.mapEmail(e));
  }
}
