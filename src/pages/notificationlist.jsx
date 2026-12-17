import TemporaryMenuPage from './TemporaryMenuPage.jsx';

// Sacchidanand API menu ID 42; source MVC action: /Notification/NotificationList
// This route is local React only. Replace this component's body when implementing this module.
export const menuId = 42;
export default function NotificationlistPage() {
  return <TemporaryMenuPage menuId={menuId} />;
}
