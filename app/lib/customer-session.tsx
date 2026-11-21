import { createContext, useContext } from "react";

// What the customer app's UI needs to know about who's signed in. Filled from
// Clerk on the real site, or from a pretend customer in local preview.
export interface CustomerSession {
  signedIn: boolean;
  name: string;
  email: string;
  imageUrl: string | null;
  signOut: () => void;
  /** Local preview without Clerk: sign-in buttons are shown but do nothing. */
  preview: boolean;
}

export const CustomerSessionContext = createContext<CustomerSession>({
  signedIn: false,
  name: "",
  email: "",
  imageUrl: null,
  signOut: () => {},
  preview: false,
});

export const useCustomerSession = () => useContext(CustomerSessionContext);
