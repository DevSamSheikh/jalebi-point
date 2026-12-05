export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type PriceType = "kg" | "plate";

export type OrderStatus = "pending" | "served" | "cancelled";

export type OrderType = "dine-in" | "takeaway";

/** One item passed to the create_order database function. */
export type CreateOrderItem = {
  product_name: string;
  price_type: PriceType;
  unit_price: number;
  quantity: number;
};

/** Arguments accepted by the create_order database function. */
export type CreateOrderArgs = {
  p_items: CreateOrderItem[];
};

/** One order line sent to the sync_order database function. */
export type SyncOrderItem = {
  id: string;
  product_name: string;
  price_type: PriceType;
  unit_price: number;
  quantity: number;
  position?: number;
};

/** Arguments accepted by the sync_order database function. */
export type SyncOrderArgs = {
  p_order: {
    id: string;
    token_number: number;
    order_date: string;
    device_code: string | null;
    status: OrderStatus;
    order_type: OrderType;
    created_at: string;
    served_at: string | null;
  };
  p_items: SyncOrderItem[];
};

/** Arguments accepted by the sync_order_status database function. */
export type SyncOrderStatusArgs = {
  p_order_id: string;
  p_status: OrderStatus;
  p_served_at: string | null;
  p_changed_at: string;
};

export type Database = {
  public: {
    Tables: {
      products: {
        Row: {
          id: number;
          name: string;
          name_ur: string | null;
          price: number;
          price_type: PriceType;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          name_ur?: string | null;
          price: number;
          price_type: PriceType;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          name_ur?: string | null;
          price?: number;
          price_type?: PriceType;
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          token_number: number;
          order_date: string;
          device_code: string | null;
          total_amount: number;
          status: OrderStatus;
          order_type: OrderType;
          token_conflict: boolean;
          created_at: string;
          served_at: string | null;
          status_changed_at: string | null;
        };
        Insert: {
          id?: string;
          token_number: number;
          order_date?: string;
          device_code?: string | null;
          total_amount: number;
          status?: OrderStatus;
          order_type?: OrderType;
          token_conflict?: boolean;
          created_at?: string;
          served_at?: string | null;
          status_changed_at?: string | null;
        };
        Update: {
          id?: string;
          token_number?: number;
          order_date?: string;
          device_code?: string | null;
          total_amount?: number;
          status?: OrderStatus;
          order_type?: OrderType;
          token_conflict?: boolean;
          created_at?: string;
          served_at?: string | null;
          status_changed_at?: string | null;
        };
        Relationships: [];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          product_name: string;
          price_type: PriceType;
          unit_price: number;
          quantity: number;
          line_total: number;
          position: number;
        };
        Insert: {
          id?: string;
          order_id: string;
          product_name: string;
          price_type: PriceType;
          unit_price: number;
          quantity: number;
          line_total: number;
          position?: number;
        };
        Update: {
          id?: string;
          order_id?: string;
          product_name?: string;
          price_type?: PriceType;
          unit_price?: number;
          quantity?: number;
          line_total?: number;
          position?: number;
        };
        Relationships: [];
      };
      expenses: {
        Row: {
          id: string;
          title: string;
          amount: number;
          category: string;
          expense_date: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          amount: number;
          category: string;
          expense_date?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          amount?: number;
          category?: string;
          expense_date?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      daily_closings: {
        Row: {
          id: string;
          closing_date: string;
          total_sales: number;
          total_orders: number;
          served_orders: number;
          pending_orders: number;
          cancelled_orders: number;
          total_expenses: number;
          net_profit: number;
          opening_cash: number;
          counted_cash: number;
          difference: number;
          closed_at: string;
        };
        Insert: {
          id?: string;
          closing_date: string;
          total_sales: number;
          total_orders: number;
          served_orders: number;
          pending_orders: number;
          cancelled_orders: number;
          total_expenses: number;
          net_profit: number;
          opening_cash?: number;
          counted_cash?: number;
          difference?: number;
          closed_at?: string;
        };
        Update: {
          id?: string;
          closing_date?: string;
          total_sales?: number;
          total_orders?: number;
          served_orders?: number;
          pending_orders?: number;
          cancelled_orders?: number;
          total_expenses?: number;
          net_profit?: number;
          opening_cash?: number;
          counted_cash?: number;
          difference?: number;
          closed_at?: string;
        };
        Relationships: [];
      };
      settings: {
        Row: {
          id: number;
          shop_name: string;
          currency_symbol: string;
          token_prefix: string;
          language: "en" | "ur";
          day_cutoff_time: string;
        };
        Insert: {
          id?: number;
          shop_name: string;
          currency_symbol: string;
          token_prefix: string;
          language?: "en" | "ur";
          day_cutoff_time?: string;
        };
        Update: {
          id?: number;
          shop_name?: string;
          currency_symbol?: string;
          token_prefix?: string;
          language?: "en" | "ur";
          day_cutoff_time?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_order: {
        Args: CreateOrderArgs;
        Returns: Database["public"]["Tables"]["orders"]["Row"];
      };
      sync_order: {
        Args: SyncOrderArgs;
        Returns: Database["public"]["Tables"]["orders"]["Row"];
      };
      sync_order_status: {
        Args: SyncOrderStatusArgs;
        Returns: Database["public"]["Tables"]["orders"]["Row"];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type Product = Database["public"]["Tables"]["products"]["Row"];
export type Order = Database["public"]["Tables"]["orders"]["Row"];
export type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];
export type Expense = Database["public"]["Tables"]["expenses"]["Row"];
export type Settings = Database["public"]["Tables"]["settings"]["Row"];
export type DailyClosing =
  Database["public"]["Tables"]["daily_closings"]["Row"];
