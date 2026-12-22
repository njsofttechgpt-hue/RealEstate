import Header from '../components/Header.jsx';
import HeaderPageSearch from '../components/HeaderPageSearch.jsx';
import HorizontalMenu from '../components/HorizontalMenu.jsx';
import Footer from '../components/Footer.jsx';
import ThemeCustomizer from '../components/ThemeCustomizer.jsx';
import RemoveNotificationModal from '../components/RemoveNotificationModal.jsx';

export default function MainLayout({ children, layout = "horizontal", user, onLogout, companySelection }) {
  return <>
    <div id="layout-wrapper">
      <Header user={user} onLogout={onLogout} />
      <HeaderPageSearch menuList={user?.menuList || []} />
      <RemoveNotificationModal />
      <HorizontalMenu layout={layout} menuList={user?.menuList || []} onLogout={onLogout} companySelection={companySelection} />
      <div className="vertical-overlay" />
      <div className="main-content">{children}<Footer /></div>
    </div>
    <button type="button" className="btn btn-danger btn-icon" id="back-to-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><i className="ri-arrow-up-line" /></button>
    <div className="customizer-setting d-none d-md-block">
      <button type="button" className="btn-info rounded-pill shadow-lg btn btn-icon btn-lg p-2" data-bs-toggle="offcanvas" data-bs-target="#theme-settings-offcanvas" aria-controls="theme-settings-offcanvas" aria-label="Customize theme"><i className="mdi mdi-spin mdi-cog-outline fs-22" /></button>
    </div>
    <ThemeCustomizer companySelection={companySelection} />
  </>;
}
