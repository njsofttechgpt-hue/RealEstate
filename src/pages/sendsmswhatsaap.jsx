import TemporaryMenuPage from './TemporaryMenuPage.jsx';

// Sacchidanand API menu ID 63; source MVC action: /Notification/SendSmsWhatsApp
// This route is local React only. Replace this component's body when implementing this module.
export const menuId = 63;
export default function SendsmswhatsaapPage() {
  return <TemporaryMenuPage menuId={menuId} />;
}
