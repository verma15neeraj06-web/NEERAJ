import { Route, Switch } from "wouter";
import Protected from "./_core/Protected";
import AdminOnly from "./components/gcc/AdminOnly";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import AdminLogin from "./pages/AdminLogin";
import AdminRegister from "./pages/AdminRegister";
import Currency from "./pages/Currency";
import Gateway from "./pages/Gateway";
import Deposit from "./pages/Deposit";
import ForgotPassword from "./pages/ForgotPassword";
import Wallet from "./pages/Wallet";
import Transfer from "./pages/Transfer";
import CrossBorder from "./pages/CrossBorder";
import Withdraw from "./pages/Withdraw";
import Ledger from "./pages/Ledger";
import Settings from "./pages/Settings";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminAccounts from "./pages/admin/AdminAccounts";
import AdminSettings from "./pages/admin/AdminSettings";
import AdminAppointments from "./pages/admin/AdminAppointments";
import AdminResignations from "./pages/admin/AdminResignations";
import AdminPensionRegister from "./pages/admin/AdminPensionRegister";
import AdminAwards from "./pages/admin/AdminAwards";
import AdminBanknotes from "./pages/admin/AdminBanknotes";
import AdminQualityIndex from "./pages/admin/AdminQualityIndex";
import AdminPartners from "./pages/admin/AdminPartners";
import AdminEmergencyFund from "./pages/admin/AdminEmergencyFund";
import AdminEmergencyCountries from "./pages/admin/AdminEmergencyCountries";
import AdminDeduction from "./pages/admin/AdminDeduction";
import AdminAnalytics from "./pages/admin/AdminAnalytics";
import AdminComplaints from "./pages/admin/AdminComplaints";
import AdminLedger from "./pages/admin/AdminLedger";
import AdminPasswordResets from "./pages/admin/AdminPasswordResets";
import AdminConsumerIntake from "./pages/admin/AdminConsumerIntake";
import AdminGateway from "./pages/admin/AdminGateway";
import AdminDeposits from "./pages/admin/AdminDeposits";
import AdminCrypto from "./pages/admin/AdminCrypto";
import AdminReferrals from "./pages/admin/AdminReferrals";
import Referrals from "./pages/wallet/Referrals";
import MyIdCard from "./pages/wallet/MyIdCard";
import RenewIdCard from "./pages/wallet/RenewIdCard";
import ExportData from "./pages/wallet/ExportData";
import AdminCoinBank from "./pages/admin/AdminCoinBank";
import AdminCurrentAccount from "./pages/admin/AdminCurrentAccount";
import AdminAllocation from "./pages/admin/AdminAllocation";
import AdminIncompleteRegistrations from "./pages/admin/AdminIncompleteRegistrations";
import AdminOfficialEmail from "./pages/admin/AdminOfficialEmail";
import AdminAcceptance from "./pages/admin/AdminAcceptance";
import AdminRails from "./pages/admin/AdminRails";
import AdminApprovals from "./pages/admin/AdminApprovals";
import AdminIdCards from "./pages/admin/AdminIdCards";
import AdminFlights from "./pages/admin/AdminFlights";
import AdminFuel from "./pages/admin/AdminFuel";
import AdminHotels from "./pages/admin/AdminHotels";
import AdminCabs from "./pages/admin/AdminCabs";
import AdminGroceries from "./pages/admin/AdminGroceries";
import AdminCinemas from "./pages/admin/AdminCinemas";
import AdminShips from "./pages/admin/AdminShips";
import AdminGoogleServices from "./pages/admin/AdminGoogleServices";
import AdminJewelry from "./pages/admin/AdminJewelry";
import AdminApparel from "./pages/admin/AdminApparel";
import AdminCosmetics from "./pages/admin/AdminCosmetics";
import AdminRecharges from "./pages/admin/AdminRecharges";
import AdminElectronics from "./pages/admin/AdminElectronics";
import AdminHealthcare from "./pages/admin/AdminHealthcare";
import AdminBridge from "./pages/admin/AdminBridge";
import Flights from "./pages/wallet/Flights";
import FuelStations from "./pages/wallet/FuelStations";
import Hotels from "./pages/wallet/Hotels";
import Cabs from "./pages/wallet/Cabs";
import Groceries from "./pages/wallet/Groceries";
import Cinemas from "./pages/wallet/Cinemas";
import Ships from "./pages/wallet/Ships";
import GoogleServices from "./pages/wallet/GoogleServices";
import Jewelry from "./pages/wallet/Jewelry";
import Apparel from "./pages/wallet/Apparel";
import Cosmetics from "./pages/wallet/Cosmetics";
import Recharges from "./pages/wallet/Recharges";
import Electronics from "./pages/wallet/Electronics";
import Healthcare from "./pages/wallet/Healthcare";
import DualRail from "./pages/wallet/DualRail";
import VerifyCard from "./pages/VerifyCard";

export default function App() {
  return (
    <Switch>
      {/* Public */}
      <Route path="/" component={Home} />
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/admin/login" component={AdminLogin} />
      <Route path="/admin/register" component={AdminRegister} />

      {/* Public card verification — what a printed card's QR code opens */}
      <Route path="/verify-card" component={VerifyCard} />

      {/* Coin and note printing — admin only (§6.9) */}
      <Route path="/currency">
        <AdminOnly>
          <Currency />
        </AdminOnly>
      </Route>

      {/* Consumer wallet */}
      <Route path="/wallet">
        <Protected>
          <Wallet />
        </Protected>
      </Route>
      <Route path="/wallet/transfer">
        <Protected>
          <Transfer />
        </Protected>
      </Route>
      <Route path="/wallet/cross-border">
        <Protected>
          <CrossBorder />
        </Protected>
      </Route>
      <Route path="/wallet/withdraw">
        <Protected>
          <Withdraw />
        </Protected>
      </Route>
      <Route path="/wallet/payments">
        <Protected>
          <Gateway />
        </Protected>
      </Route>
      <Route path="/wallet/deposit">
        <Protected>
          <Deposit />
        </Protected>
      </Route>
      <Route path="/wallet/ledger">
        <Protected>
          <Ledger />
        </Protected>
      </Route>
      <Route path="/wallet/referrals">
        <Protected>
          <Referrals />
        </Protected>
      </Route>
      <Route path="/wallet/id-card">
        <Protected>
          <MyIdCard />
        </Protected>
      </Route>
      <Route path="/wallet/id-card/renew">
        <Protected>
          <RenewIdCard />
        </Protected>
      </Route>
      <Route path="/wallet/settings">
        <Protected>
          <Settings />
        </Protected>
      </Route>
      <Route path="/wallet/export">
        <Protected>
          <ExportData />
        </Protected>
      </Route>
      <Route path="/wallet/flights">
        <Protected>
          <Flights />
        </Protected>
      </Route>
      <Route path="/wallet/fuel">
        <Protected>
          <FuelStations />
        </Protected>
      </Route>
      <Route path="/wallet/hotels">
        <Protected>
          <Hotels />
        </Protected>
      </Route>
      <Route path="/wallet/cabs">
        <Protected>
          <Cabs />
        </Protected>
      </Route>
      <Route path="/wallet/groceries">
        <Protected>
          <Groceries />
        </Protected>
      </Route>
      <Route path="/wallet/cinemas">
        <Protected>
          <Cinemas />
        </Protected>
      </Route>
      <Route path="/wallet/ships">
        <Protected>
          <Ships />
        </Protected>
      </Route>
      <Route path="/wallet/google-services">
        <Protected>
          <GoogleServices />
        </Protected>
      </Route>
      <Route path="/wallet/jewelry">
        <Protected>
          <Jewelry />
        </Protected>
      </Route>
      <Route path="/wallet/apparel">
        <Protected>
          <Apparel />
        </Protected>
      </Route>
      <Route path="/wallet/cosmetics">
        <Protected>
          <Cosmetics />
        </Protected>
      </Route>
      <Route path="/wallet/recharges">
        <Protected>
          <Recharges />
        </Protected>
      </Route>
      <Route path="/wallet/electronics">
        <Protected>
          <Electronics />
        </Protected>
      </Route>
      <Route path="/wallet/healthcare">
        <Protected>
          <Healthcare />
        </Protected>
      </Route>
      <Route path="/wallet/dual-rail">
        <Protected>
          <DualRail variant="consumer" />
        </Protected>
      </Route>

      {/* Admin console */}
      <Route path="/admin">
        <Protected>
          <AdminDashboard />
        </Protected>
      </Route>
      <Route path="/admin/accounts">
        <Protected>
          <AdminAccounts />
        </Protected>
      </Route>
      <Route path="/admin/coin-bank">
        <Protected>
          <AdminCoinBank />
        </Protected>
      </Route>
      <Route path="/admin/acceptance">
        <Protected>
          <AdminAcceptance />
        </Protected>
      </Route>
      <Route path="/admin/rails">
        <Protected>
          <AdminRails />
        </Protected>
      </Route>
      <Route path="/admin/current-account">
        <Protected>
          <AdminCurrentAccount />
        </Protected>
      </Route>
      <Route path="/admin/allocation">
        <Protected>
          <AdminAllocation />
        </Protected>
      </Route>
      <Route path="/admin/incomplete-registrations">
        <Protected>
          <AdminIncompleteRegistrations />
        </Protected>
      </Route>
      <Route path="/admin/official-email">
        <Protected>
          <AdminOfficialEmail />
        </Protected>
      </Route>
      <Route path="/admin/settings">
        <Protected>
          <AdminSettings />
        </Protected>
      </Route>
      <Route path="/admin/appointments">
        <Protected>
          <AdminAppointments />
        </Protected>
      </Route>
      <Route path="/admin/resignations">
        <Protected>
          <AdminResignations />
        </Protected>
      </Route>
      <Route path="/admin/pension-register">
        <Protected>
          <AdminPensionRegister />
        </Protected>
      </Route>
      <Route path="/admin/awards">
        <Protected>
          <AdminAwards />
        </Protected>
      </Route>
      <Route path="/admin/banknotes">
        <Protected>
          <AdminBanknotes />
        </Protected>
      </Route>
      <Route path="/admin/quality-index">
        <Protected>
          <AdminQualityIndex />
        </Protected>
      </Route>
      <Route path="/admin/partners">
        <Protected>
          <AdminPartners />
        </Protected>
      </Route>
      <Route path="/admin/emergency-fund">
        <Protected>
          <AdminEmergencyFund />
        </Protected>
      </Route>
      <Route path="/admin/emergency-countries">
        <Protected>
          <AdminEmergencyCountries />
        </Protected>
      </Route>
      <Route path="/admin/deduction">
        <Protected>
          <AdminDeduction />
        </Protected>
      </Route>
      <Route path="/admin/analytics">
        <Protected>
          <AdminAnalytics />
        </Protected>
      </Route>
      <Route path="/admin/complaints">
        <Protected>
          <AdminComplaints />
        </Protected>
      </Route>
      <Route path="/admin/ledger">
        <Protected>
          <AdminLedger />
        </Protected>
      </Route>
      <Route path="/admin/password-resets">
        <Protected>
          <AdminPasswordResets />
        </Protected>
      </Route>
      <Route path="/admin/consumer-data">
        <Protected>
          <AdminConsumerIntake />
        </Protected>
      </Route>
      <Route path="/admin/gateway">
        <Protected>
          <AdminGateway />
        </Protected>
      </Route>
      <Route path="/admin/deposits">
        <Protected>
          <AdminDeposits />
        </Protected>
      </Route>
      <Route path="/admin/crypto">
        <Protected>
          <AdminCrypto />
        </Protected>
      </Route>
      <Route path="/admin/referrals">
        <Protected>
          <AdminReferrals />
        </Protected>
      </Route>

      <Route path="/admin/id-cards">
        <Protected>
          <AdminIdCards />
        </Protected>
      </Route>
      <Route path="/admin/approvals">
        <Protected>
          <AdminApprovals />
        </Protected>
      </Route>
      <Route path="/admin/flights">
        <Protected>
          <AdminFlights />
        </Protected>
      </Route>
      <Route path="/admin/fuel">
        <Protected>
          <AdminFuel />
        </Protected>
      </Route>
      <Route path="/admin/hotels">
        <Protected>
          <AdminHotels />
        </Protected>
      </Route>
      <Route path="/admin/cabs">
        <Protected>
          <AdminCabs />
        </Protected>
      </Route>
      <Route path="/admin/groceries">
        <Protected>
          <AdminGroceries />
        </Protected>
      </Route>
      <Route path="/admin/cinemas">
        <Protected>
          <AdminCinemas />
        </Protected>
      </Route>
      <Route path="/admin/ships">
        <Protected>
          <AdminShips />
        </Protected>
      </Route>
      <Route path="/admin/google-services">
        <Protected>
          <AdminGoogleServices />
        </Protected>
      </Route>
      <Route path="/admin/jewelry">
        <Protected>
          <AdminJewelry />
        </Protected>
      </Route>
      <Route path="/admin/apparel">
        <Protected>
          <AdminApparel />
        </Protected>
      </Route>
      <Route path="/admin/cosmetics">
        <Protected>
          <AdminCosmetics />
        </Protected>
      </Route>
      <Route path="/admin/recharges">
        <Protected>
          <AdminRecharges />
        </Protected>
      </Route>
      <Route path="/admin/electronics">
        <Protected>
          <AdminElectronics />
        </Protected>
      </Route>
      <Route path="/admin/healthcare">
        <Protected>
          <AdminHealthcare />
        </Protected>
      </Route>
      <Route path="/admin/bridge">
        <Protected>
          <AdminBridge />
        </Protected>
      </Route>
      <Route path="/admin/dual-rail">
        <Protected>
          <DualRail variant="admin" />
        </Protected>
      </Route>

      <Route>{() => <div className="p-8">Not found</div>}</Route>
    </Switch>
  );
}
