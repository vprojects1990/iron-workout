import { useState, useEffect, useCallback, useRef } from 'react';
import { db } from '@/db';
import { workoutSessions, workoutTemplates } from '@/db/schema';
import { desc, gte, isNotNull, and } from 'drizzle-orm';
import { TemplateWithDetails } from './useWorkoutTemplates';
import { getStartOfWeek, getStartOfDay, getDaysSinceDate } from '@/utils/dates';
import { fetchTemplateDetails } from '@/db/queries';
import { restDayPreview, formatNextWorkout, nextWorkoutAfterToday, stripDayPrefix, type NextWorkoutNote } from '@/utils/nextWorkout';
import { logError } from '@/utils/errorLog';
import { FULL_DAYS } from '@/constants/Labels';

export { getStartOfWeek, getStartOfDay } from '@/utils/dates';

export interface DashboardData {
  latestToday?: { id: string; name: string; minutes: number | null };
  completedTemplateIds?: string[];
  thisWeek: {
    workoutCount: number;
    streak: number;
    workoutDays: number[]; // Days of the week with workouts (0=Mon, 6=Sun)
  };
  suggestedWorkout: {
    template: TemplateWithDetails;
    reason: string;
    restUntil?: string;
  } | null;
  hasHistory: boolean;
  workedOutToday: boolean;
  /** Once today is logged: "Next: Upper, Thursday" and any rest days before it. */
  nextWorkout: NextWorkoutNote | null;
  /**
   * The session the Workout tab's progress section is about: today's suggestion until today is
   * logged, then the next workout in the split. Null when there's nothing to suggest.
   */
  nextUp: { templateId: string; name: string; when: string } | null;
}

/** "Tomorrow", "Thursday" or "Next Thursday", for the "Next up" section. */
function nextUpWhen(daysAway: number, dayOfWeek: number): string {
  if (daysAway === 1) return 'Tomorrow';
  return daysAway === 7 ? `Next ${FULL_DAYS[dayOfWeek]}` : FULL_DAYS[dayOfWeek];
}

function formatReason(template: TemplateWithDetails, currentDayOfWeek: number): string {
  // Check if the template is scheduled for today
  if (template.dayOfWeek !== null && template.dayOfWeek === currentDayOfWeek) {
    return 'Scheduled for today';
  }

  // Otherwise, show how long since last performed
  if (!template.lastPerformed) {
    return 'Never performed';
  }

  const days = getDaysSinceDate(template.lastPerformed);
  if (days === 0) return 'Done today';
  if (days === 1) return 'Last done yesterday';
  return `Last done ${days} days ago`;
}

export function useWorkoutDashboard(splitId?: string) {
  const [data, setData] = useState<DashboardData>({
    thisWeek: { workoutCount: 0, streak: 0, workoutDays: [] },
    suggestedWorkout: null,
    hasHistory: false,
    workedOutToday: false,
    nextWorkout: null,
    nextUp: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const sequence = useRef(0);
  const fetchDashboardData = useCallback(async () => {
    const request = ++sequence.current;
    try {
      setLoading(true);

      const now = new Date();
      const startOfWeek = getStartOfWeek(now);
      const startOfToday = getStartOfDay(now);
      // Monday = 0, Sunday = 6
      const currentDayOfWeek = now.getDay() === 0 ? 6 : now.getDay() - 1;

      // 1. Get completed sessions from this week
      const weekSessions = await db
        .select()
        .from(workoutSessions)
        .where(
          and(
            isNotNull(workoutSessions.completedAt),
            gte(workoutSessions.completedAt, startOfWeek)
          )
        );

      const workoutCount = weekSessions.length;

      // Calculate which days of the week had workouts (0=Mon, 6=Sun)
      const workoutDaysSet = new Set<number>();
      for (const session of weekSessions) {
        if (session.completedAt) {
          const dayOfWeek = session.completedAt.getDay();
          // Convert to Monday=0 format
          const adjustedDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
          workoutDaysSet.add(adjustedDay);
        }
      }
      const workoutDays = Array.from(workoutDaysSet).sort((a, b) => a - b);

      // Check if worked out today
      const todaySessions = weekSessions.filter(
        s => s.completedAt && s.completedAt >= startOfToday
      );
      const workedOutToday = todaySessions.length > 0;

      // 2. Calculate streak (consecutive days with workouts)
      const allCompletedSessions = await db
        .select()
        .from(workoutSessions)
        .where(isNotNull(workoutSessions.completedAt))
        .orderBy(desc(workoutSessions.completedAt));

      const hasHistory = allCompletedSessions.length > 0;

      let streak = 0;
      if (hasHistory) {
        // Get unique dates (days) with workouts
        const workoutDates = new Set<string>();
        for (const session of allCompletedSessions) {
          if (session.completedAt) {
            const dateStr = getStartOfDay(session.completedAt).toISOString();
            workoutDates.add(dateStr);
          }
        }

        // Count consecutive days backwards from today (or yesterday if no workout today)
        let checkDate = getStartOfDay(now);

        // If no workout today, start checking from yesterday
        if (!workedOutToday) {
          checkDate.setDate(checkDate.getDate() - 1);
        }

        while (workoutDates.has(checkDate.toISOString())) {
          streak++;
          checkDate.setDate(checkDate.getDate() - 1);
        }
      }

      // 3. Get suggested workout
      const plans = await db.select().from(workoutTemplates);
      const allTemplates = splitId ? plans.filter(t => t.splitId === splitId) : plans;

      let suggestedWorkout: DashboardData['suggestedWorkout'] = null;

      if (allTemplates.length > 0) {
        const templateIds = allTemplates.map(t => t.id);

        // Use shared query for exercise counts and last performed dates
        const { exerciseCounts, lastPerformed } = fetchTemplateDetails(templateIds);

        // Build templates with details using the batch results
        const templatesWithDetails: TemplateWithDetails[] = allTemplates.map(template => ({
          id: template.id,
          name: template.name,
          type: template.type,
          orderIndex: template.orderIndex,
          dayOfWeek: template.dayOfWeek,
          exerciseCount: exerciseCounts.get(template.id) ?? 0,
          lastPerformed: lastPerformed.get(template.id) ?? null,
        }));

        // Find the best suggestion
        // Priority 1: Template scheduled for today (by dayOfWeek)
        const todayTemplate = templatesWithDetails.find(
          t => t.dayOfWeek !== null && t.dayOfWeek === currentDayOfWeek
        );

        const preview = !workedOutToday && !todayTemplate ? restDayPreview(allTemplates, currentDayOfWeek) : null;
        const upcoming = preview && templatesWithDetails.find(t => t.id === preview.id);
        if (todayTemplate) {
          suggestedWorkout = {
            template: todayTemplate,
            reason: formatReason(todayTemplate, currentDayOfWeek),
          };
        } else if (preview && upcoming) {
          suggestedWorkout = {
            template: upcoming,
            reason: 'Rest day',
            restUntil: preview.daysAway === 1 ? 'tomorrow' : FULL_DAYS[preview.dayOfWeek],
          };
        } else {
          // No unambiguous schedule: Least recently performed template
          // Never-done first, then oldest last-performed first
          const sortedByLastPerformed = [...templatesWithDetails].sort(
            (a, b) =>
              (a.lastPerformed?.getTime() ?? -Infinity) - (b.lastPerformed?.getTime() ?? -Infinity)
          );

          const leastRecent = sortedByLastPerformed[0];
          if (leastRecent) {
            suggestedWorkout = {
              template: leastRecent,
              reason: formatReason(leastRecent, currentDayOfWeek),
            };
          }
        }
      }

      // 4. Next scheduled workout, shown once today's is logged (never fails the dashboard)
      let nextWorkout: NextWorkoutNote | null = null;
      let nextUp: DashboardData['nextUp'] = null;
      if (workedOutToday) {
        try {
          const next = nextWorkoutAfterToday(todaySessions, allTemplates, now);
          if (next) {
            nextWorkout = formatNextWorkout(next);
            nextUp = { templateId: next.id, name: next.name, when: nextUpWhen(next.daysAway, next.dayOfWeek) };
          }
        } catch (e) {
          logError('next-workout', e);
        }
      }
      // Before today is logged, or when there's no scheduled next workout (a session finished
      // after midnight counts for yesterday; workouts without weekdays), use the suggestion,
      // unless it's a workout already done today
      if (!nextUp && suggestedWorkout) {
        const t = suggestedWorkout.template;
        const doneToday = todaySessions.some(s => s.templateId === t.id);
        if (!doneToday) {
          nextUp = {
            templateId: t.id,
            name: stripDayPrefix(t.name),
            // Calendar day, as TodayCard and formatReason use
            when: t.dayOfWeek !== null && t.dayOfWeek === currentDayOfWeek ? 'Today' : 'Suggested',
          };
        }
      }

      if (request !== sequence.current) return;
      const latest = allCompletedSessions[0];
      setData({
        latestToday: workedOutToday && latest ? {
          id: latest.id, name: stripDayPrefix(latest.templateName),
          minutes: latest.durationSeconds == null ? null : Math.round(latest.durationSeconds / 60),
        } : undefined,
        completedTemplateIds: weekSessions.flatMap(s => s.templateId ? [s.templateId] : []),
        thisWeek: { workoutCount, streak, workoutDays },
        suggestedWorkout,
        hasHistory,
        workedOutToday,
        nextWorkout,
        nextUp,
      });
      setError(null);
    } catch (e) {
      if (request === sequence.current) setError(e instanceof Error ? e : new Error('Failed to fetch dashboard data'));
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [splitId]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  return { data, loading, error, refetch: fetchDashboardData };
}
