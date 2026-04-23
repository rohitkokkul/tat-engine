/**
 * TAT Engine Analytics Utility
 * Follows the Measurement Strategy defined in analytics_strategy.md
 */

export type AnalyticsEvent = 
  | { name: 'dashboard_viewed', properties: { page_name: string } }
  | { name: 'filter_applied', properties: { filter_type: string, values: string[] } }
  | { name: 'report_exported', properties: { filters_active: boolean } }
  | { name: 'risk_drilldown', properties: { warehouse: string, channel: string } };

class Analytics {
  private enabled = true;

  track(event: AnalyticsEvent) {
    if (!this.enabled) return;

    const timestamp = new Date().toISOString();
    const payload = {
      ...event,
      timestamp,
      context: {
        url: window.location.href,
        userAgent: navigator.userAgent
      }
    };

    // For now, we log to console in a structured format.
    // This can be easily replaced with a call to GA4, Mixpanel, or an internal API.
    console.group(`[Analytics] ${event.name}`);
    console.log('Payload:', payload);
    console.groupEnd();

    // Future: api.post('/analytics/track', payload);
  }

  disable() { this.enabled = false; }
  enable() { this.enabled = true; }
}

export const analytics = new Analytics();
