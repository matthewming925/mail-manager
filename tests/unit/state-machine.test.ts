import { describe, it, expect } from 'vitest';
import {
  ApplicationStateTransitions,
  WorkflowStateTransitions,
  ApplicationStatusEnum,
  WorkflowStateEnum,
} from '@mail-manager/schemas';

describe('Application State Machine', () => {
  const isValidTransition = (from: string, to: string): boolean => {
    const transitions = ApplicationStateTransitions[from as keyof typeof ApplicationStateTransitions];
    return (transitions as string[]).includes(to);
  };

  it('NEW can transition to APPLIED, CONFIRMATION_RECEIVED, RECRUITER_CONTACTED, UNKNOWN', () => {
    expect(isValidTransition('NEW', 'APPLIED')).toBe(true);
    expect(isValidTransition('NEW', 'CONFIRMATION_RECEIVED')).toBe(true);
    expect(isValidTransition('NEW', 'RECRUITER_CONTACTED')).toBe(true);
    expect(isValidTransition('NEW', 'UNKNOWN')).toBe(true);
    expect(isValidTransition('NEW', 'INTERVIEW_SCHEDULED')).toBe(false);
    expect(isValidTransition('NEW', 'OFFER_STAGE')).toBe(false);
  });

  it('INTERVIEW_REQUESTED can transition to WAITING_USER_APPROVAL, AVAILABILITY_SENT, INTERVIEW_SCHEDULED', () => {
    expect(isValidTransition('INTERVIEW_REQUESTED', 'WAITING_USER_APPROVAL')).toBe(true);
    expect(isValidTransition('INTERVIEW_REQUESTED', 'AVAILABILITY_SENT')).toBe(true);
    expect(isValidTransition('INTERVIEW_REQUESTED', 'INTERVIEW_SCHEDULED')).toBe(true);
    expect(isValidTransition('INTERVIEW_REQUESTED', 'SENT')).toBe(false);
  });

  it('WAITING_USER_APPROVAL can transition to AVAILABILITY_SENT, INTERVIEW_SCHEDULED, or REJECTED', () => {
    expect(isValidTransition('WAITING_USER_APPROVAL', 'AVAILABILITY_SENT')).toBe(true);
    expect(isValidTransition('WAITING_USER_APPROVAL', 'INTERVIEW_SCHEDULED')).toBe(true);
    expect(isValidTransition('WAITING_USER_APPROVAL', 'REJECTED')).toBe(true);
    expect(isValidTransition('WAITING_USER_APPROVAL', 'SENT')).toBe(false);
  });

  it('REJECTED can only transition to CLOSED', () => {
    expect(isValidTransition('REJECTED', 'CLOSED')).toBe(true);
    expect(isValidTransition('REJECTED', 'OFFER_STAGE')).toBe(false);
    expect(isValidTransition('REJECTED', 'INTERVIEW_SCHEDULED')).toBe(false);
  });

  it('CLOSED has no valid transitions (terminal state)', () => {
    const transitions = ApplicationStateTransitions.CLOSED;
    expect((transitions as string[]).length).toBe(0);
  });
});

describe('Workflow State Machine', () => {
  const isValidTransition = (from: string, to: string): boolean => {
    const transitions = WorkflowStateTransitions[from as keyof typeof WorkflowStateTransitions];
    return (transitions as string[]).includes(to);
  };

  it('RECEIVED can transition to CLASSIFIED or FAILED', () => {
    expect(isValidTransition('RECEIVED', 'CLASSIFIED')).toBe(true);
    expect(isValidTransition('RECEIVED', 'FAILED')).toBe(true);
    expect(isValidTransition('RECEIVED', 'SENT')).toBe(false);
  });

  it('READY_TO_SEND can transition to SENT, CALENDAR_PENDING, or FAILED', () => {
    expect(isValidTransition('READY_TO_SEND', 'SENT')).toBe(true);
    expect(isValidTransition('READY_TO_SEND', 'CALENDAR_PENDING')).toBe(true);
    expect(isValidTransition('READY_TO_SEND', 'COMPLETED')).toBe(false);
  });

  it('CALENDAR_BOOKED can transition to COMPLETED or RESCHEDULE_REQUESTED', () => {
    expect(isValidTransition('CALENDAR_BOOKED', 'COMPLETED')).toBe(true);
    expect(isValidTransition('CALENDAR_BOOKED', 'RESCHEDULE_REQUESTED')).toBe(true);
    expect(isValidTransition('CALENDAR_BOOKED', 'SENT')).toBe(false);
  });

  it('COMPLETED and FAILED and CANCELLED are terminal states', () => {
    expect((WorkflowStateTransitions.COMPLETED as string[]).length).toBe(0);
    expect((WorkflowStateTransitions.FAILED as string[]).length).toBe(0);
    expect((WorkflowStateTransitions.CANCELLED as string[]).length).toBe(0);
  });
});

describe('Schema Enums', () => {
  it('all email classification types are valid', () => {
    const types = [
      'INTERVIEW_REQUEST',
      'INTERVIEW_CONFIRMATION',
      'RECRUITER_OUTREACH',
      'ASSESSMENT_REQUEST',
      'REJECTION',
      'APPLICATION_CONFIRMATION',
      'FOLLOW_UP_NEEDED',
      'OFFER_RELATED',
      'INFO_REQUEST',
      'SPAM_OR_IRRELEVANT',
      'UNKNOWN',
    ];
    for (const type of types) {
      expect(() => ApplicationStatusEnum.parse(type)).not.toThrow();
    }
  });
});
