/**
 * Calendar Service
 *
 * Calendar automation using Microsoft Graph.
 */

import { GraphClient } from './graph-client';

export interface CalendarEvent {
  id?: string;
  subject: string;
  body?: {
    content: string;
    contentType: 'text' | 'html';
  };
  start: {
    dateTime: string;
    timeZone: string;
  };
  end: {
    dateTime: string;
    timeZone: string;
  };
  location?: {
    displayName: string;
  };
  attendees?: {
    email: string;
    name?: string;
    type: 'required' | 'optional';
  }[];
  isOnlineMeeting?: boolean;
  onlineMeetingUrl?: string;
}

export interface TimeSlot {
  start: Date;
  end: Date;
  available: boolean;
}

interface GraphEvent {
  id: string;
  subject: string;
  body?: {
    content: string;
    contentType: string;
  };
  start: {
    dateTime: string;
    timeZone: string;
  };
  end: {
    dateTime: string;
    timeZone: string;
  };
  location?: {
    displayName: string;
  };
  attendees?: {
    emailAddress: {
      address: string;
      name: string;
    };
    type: string;
  }[];
  isOnlineMeeting?: boolean;
  onlineMeeting?: {
    joinUrl: string;
  };
}

interface FreeBusyResponse {
  value: {
    scheduleId: string;
    scheduleItems: {
      status: string;
      start: { dateTime: string; timeZone: string };
      end: { dateTime: string; timeZone: string };
    }[];
  }[];
}

/**
 * Calendar Service using Microsoft Graph
 */
export class CalendarService {
  private client: GraphClient;
  private userEmail: string;
  private timeZone: string;

  constructor(client: GraphClient, userEmail: string, timeZone = 'America/Phoenix') {
    this.client = client;
    this.userEmail = userEmail;
    this.timeZone = timeZone;
  }

  /**
   * Get calendar events for a date range
   */
  async getEvents(startDate: Date, endDate: Date): Promise<CalendarEvent[]> {
    const start = startDate.toISOString();
    const end = endDate.toISOString();

    const response = await this.client.get<{ value: GraphEvent[] }>(
      `/users/${this.userEmail}/calendarView?startDateTime=${start}&endDateTime=${end}&$orderby=start/dateTime`
    );

    return response.value.map(e => this.mapEvent(e));
  }

  /**
   * Get today's events
   */
  async getTodaysEvents(): Promise<CalendarEvent[]> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    return this.getEvents(today, tomorrow);
  }

  /**
   * Create a calendar event
   */
  async createEvent(event: CalendarEvent): Promise<CalendarEvent> {
    const graphEvent = {
      subject: event.subject,
      body: event.body ? {
        contentType: event.body.contentType,
        content: event.body.content,
      } : undefined,
      start: event.start,
      end: event.end,
      location: event.location,
      attendees: event.attendees?.map(a => ({
        emailAddress: {
          address: a.email,
          name: a.name,
        },
        type: a.type,
      })),
      isOnlineMeeting: event.isOnlineMeeting,
    };

    const created = await this.client.post<GraphEvent>(
      `/users/${this.userEmail}/events`,
      graphEvent
    );

    return this.mapEvent(created);
  }

  /**
   * Update a calendar event
   */
  async updateEvent(eventId: string, updates: Partial<CalendarEvent>): Promise<CalendarEvent> {
    const graphUpdates: Record<string, unknown> = {};

    if (updates.subject) graphUpdates.subject = updates.subject;
    if (updates.body) graphUpdates.body = updates.body;
    if (updates.start) graphUpdates.start = updates.start;
    if (updates.end) graphUpdates.end = updates.end;
    if (updates.location) graphUpdates.location = updates.location;

    const updated = await this.client.patch<GraphEvent>(
      `/users/${this.userEmail}/events/${eventId}`,
      graphUpdates
    );

    return this.mapEvent(updated);
  }

  /**
   * Delete a calendar event
   */
  async deleteEvent(eventId: string): Promise<void> {
    await this.client.delete(`/users/${this.userEmail}/events/${eventId}`);
  }

  /**
   * Find available time slots
   */
  async findAvailability(
    startDate: Date,
    endDate: Date,
    durationMinutes: number
  ): Promise<TimeSlot[]> {
    const response = await this.client.post<FreeBusyResponse>(
      '/users/' + this.userEmail + '/calendar/getSchedule',
      {
        schedules: [this.userEmail],
        startTime: {
          dateTime: startDate.toISOString(),
          timeZone: this.timeZone,
        },
        endTime: {
          dateTime: endDate.toISOString(),
          timeZone: this.timeZone,
        },
        availabilityViewInterval: durationMinutes,
      }
    );

    const busySlots = response.value[0]?.scheduleItems || [];
    return this.calculateAvailableSlots(startDate, endDate, busySlots, durationMinutes);
  }

  /**
   * Calculate available slots from busy times
   */
  private calculateAvailableSlots(
    startDate: Date,
    endDate: Date,
    busySlots: { start: { dateTime: string }; end: { dateTime: string } }[],
    durationMinutes: number
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];
    let currentTime = new Date(startDate);

    // Business hours: 8am - 5pm
    const businessStart = 8;
    const businessEnd = 17;

    while (currentTime < endDate) {
      const hour = currentTime.getHours();

      // Skip outside business hours
      if (hour < businessStart || hour >= businessEnd) {
        currentTime.setHours(hour + 1, 0, 0, 0);
        continue;
      }

      const slotEnd = new Date(currentTime.getTime() + durationMinutes * 60 * 1000);

      // Check if slot conflicts with any busy time
      const isAvailable = !busySlots.some(busy => {
        const busyStart = new Date(busy.start.dateTime);
        const busyEnd = new Date(busy.end.dateTime);
        return currentTime < busyEnd && slotEnd > busyStart;
      });

      slots.push({
        start: new Date(currentTime),
        end: slotEnd,
        available: isAvailable,
      });

      currentTime = slotEnd;
    }

    return slots;
  }

  /**
   * Map Graph event to CalendarEvent
   */
  private mapEvent(event: GraphEvent): CalendarEvent {
    return {
      id: event.id,
      subject: event.subject,
      body: event.body ? {
        content: event.body.content,
        contentType: event.body.contentType as 'text' | 'html',
      } : undefined,
      start: event.start,
      end: event.end,
      location: event.location,
      attendees: event.attendees?.map(a => ({
        email: a.emailAddress.address,
        name: a.emailAddress.name,
        type: a.type as 'required' | 'optional',
      })),
      isOnlineMeeting: event.isOnlineMeeting,
      onlineMeetingUrl: event.onlineMeeting?.joinUrl,
    };
  }
}
