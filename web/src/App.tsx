import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AuthProvider, RequireAuth } from "./auth/AuthContext";
import { SiteLayout } from "./components/SiteLayout";
import { Loading, ToastProvider } from "./components/ui";
import HomePage from "./pages/HomePage";
import SearchingPage from "./pages/SearchingPage";
import ResultsPage from "./pages/ResultsPage";
import PropertyPage from "./pages/PropertyPage";
import CheckoutPage from "./pages/CheckoutPage";
import BookingPage from "./pages/BookingPage";
import TripsPage from "./pages/TripsPage";
import OffersPage from "./pages/OffersPage";
import { LoginPage, RegisterPage } from "./pages/AuthPages";
import ListYourPropertyPage from "./pages/ListYourPropertyPage";
import HowItWorksPage from "./pages/HowItWorksPage";
import NotFoundPage from "./pages/NotFoundPage";

// Host portal and admin panel load on demand.
const OwnerLayout = lazy(() => import("./pages/owner/OwnerLayout"));
const OwnerDashboard = lazy(() => import("./pages/owner/OwnerDashboard"));
const OwnerListings = lazy(() => import("./pages/owner/OwnerListings"));
const ListingEditor = lazy(() => import("./pages/owner/ListingEditor"));
const OwnerOffers = lazy(() => import("./pages/owner/OwnerOffers"));
const OwnerBookings = lazy(() => import("./pages/owner/OwnerBookings"));

const AdminLayout = lazy(() => import("./pages/admin/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminUsers = lazy(() => import("./pages/admin/AdminUsers"));
const AdminProperties = lazy(() => import("./pages/admin/AdminProperties"));
const AdminBookings = lazy(() => import("./pages/admin/AdminBookings"));
const AdminOffers = lazy(() => import("./pages/admin/AdminOffers"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings"));

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route element={<SiteLayout />}>
                <Route index element={<HomePage />} />
                <Route path="search/finding" element={<SearchingPage />} />
                {/* The old optional refine step: links to it now go through the search screen. */}
                <Route path="search/refine" element={<ToSearching />} />
                <Route path="search" element={<ResultsPage />} />
                <Route path="property/:id" element={<PropertyPage />} />
                <Route path="book/:id" element={<RequireAuth><CheckoutPage /></RequireAuth>} />
                <Route path="bookings/:id" element={<RequireAuth><BookingPage /></RequireAuth>} />
                <Route path="trips" element={<RequireAuth><TripsPage /></RequireAuth>} />
                <Route path="offers" element={<RequireAuth><OffersPage /></RequireAuth>} />
                <Route path="login" element={<LoginPage />} />
                <Route path="register" element={<RegisterPage />} />
                <Route path="list-your-property" element={<ListYourPropertyPage />} />
                <Route path="how-it-works" element={<HowItWorksPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>

              <Route path="host" element={<RequireAuth roles={["Owner"]}><OwnerLayout /></RequireAuth>}>
                <Route index element={<OwnerDashboard />} />
                <Route path="listings" element={<OwnerListings />} />
                <Route path="listings/new" element={<ListingEditor />} />
                <Route path="listings/:id" element={<ListingEditor />} />
                <Route path="offers" element={<OwnerOffers />} />
                <Route path="bookings" element={<OwnerBookings />} />
              </Route>

              <Route path="admin" element={<RequireAuth roles={["Admin"]}><AdminLayout /></RequireAuth>}>
                <Route index element={<AdminDashboard />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="properties" element={<AdminProperties />} />
                <Route path="bookings" element={<AdminBookings />} />
                <Route path="offers" element={<AdminOffers />} />
                <Route path="settings" element={<AdminSettings />} />
              </Route>
            </Routes>
          </Suspense>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

function ToSearching() {
  const { search } = useLocation();
  return <Navigate to={`/search/finding${search}`} replace />;
}
