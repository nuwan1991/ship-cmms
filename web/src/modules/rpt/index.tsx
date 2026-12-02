import { registerLabels } from '../../platform/i18n';
import type { NavItem } from '../../platform/nav';
import { DashboardScreen, NotificationsScreen, ReportsScreen } from './RptScreens';
import { FleetScreen } from './FleetScreen';
import { EquipmentScreen } from './EquipmentScreen';
import { rptLabelsEn } from './labels.en';

registerLabels(rptLabelsEn);

export const rptNav: NavItem[] = [
  { module: 'rpt', path: '/reports/fleet', labelKey: 'rpt.nav.fleet', requiredPermission: 'rpt.dashboard.view', order: 5 },
  { module: 'rpt', path: '/reports/equipment', labelKey: 'rpt.nav.equipment', requiredPermission: 'rpt.dashboard.view', order: 6 },
  { module: 'rpt', path: '/reports/overview', labelKey: 'rpt.nav.dashboard', requiredPermission: 'rpt.dashboard.view', order: 10 },
  { module: 'rpt', path: '/reports/list', labelKey: 'rpt.nav.reports', requiredPermission: 'rpt.report.view', order: 700 },
  { module: 'rpt', path: '/reports/notifications', labelKey: 'rpt.nav.notifications', requiredPermission: 'rpt.notification.view', order: 710 },
];

export const rptRoutes = [
  { path: '/reports/fleet', element: <FleetScreen /> },
  { path: '/reports/equipment', element: <EquipmentScreen /> },
  { path: '/reports/overview', element: <DashboardScreen /> },
  { path: '/reports/list', element: <ReportsScreen /> },
  { path: '/reports/notifications', element: <NotificationsScreen /> },
];
