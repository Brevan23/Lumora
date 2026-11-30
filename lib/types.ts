export type OrderStatus = "pending" | "paid" | "fulfilled";

export type Orientation = "portrait" | "landscape";

export type PrintType = "standard" | "color";

/** "none" = plate only: the lithophane sold without the frame. */
export type FrameColor = "black" | "dark_gray" | "none";

/** Destination chosen before Stripe Checkout. Each session only offers the rates for this country. */
export type ShipCountry = "CA" | "US";

/** Stripe address object shape (collected via Checkout shipping address). */
export interface ShippingAddress {
  line1: string | null;
  line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
}

export interface Order {
  id: string;
  created_at: string;
  status: OrderStatus;
  orientation: Orientation;
  print_type: PrintType;
  frame_color: FrameColor;
  photo_path: string;
  stripe_session_id: string | null;
  customer_email: string | null;
  shipping_name: string | null;
  shipping_address: ShippingAddress | null;
  /** Checkout shipping rate display_name. Null on orders placed before shipping options. */
  shipping_method: string | null;
  /** Shipping charged, in cents. 0 is free Canada standard. Null when unknown. */
  shipping_amount: number | null;
  amount_total: number | null;
  currency: string | null;
  customer_email_sent_at: string | null;
  admin_email_sent_at: string | null;
  stl_path: string | null;
}
