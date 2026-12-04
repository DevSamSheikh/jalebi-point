export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type PriceType = "kg" | "plate";

export type OrderStatus = "pending" | "served" | "cancelled";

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
          id: number;
          token_number: number;
          order_date: string;
          total_amount: number;
          status: OrderStatus;
          created_at: string;
          served_at: string | null;
        };
        Insert: {
          id?: number;
          token_number: number;
          order_date?: string;
          total_amount: number;
          status?: OrderStatus;
          created_at?: string;
          served_at?: string | null;
        };
        Update: {
          id?: number;
          token_number?: number;
          order_date?: string;
          total_amount?: number;
          status?: OrderStatus;
          created_at?: string;
          served_at?: string | null;
        };
        Relationships: [];
      };
      order_items: {
        Row: {
          id: number;
          order_id: number;
          product_name: string;
          price_type: PriceType;
          unit_price: number;
          quantity: number;
          line_total: number;
        };
        Insert: {
          id?: number;
          order_id: number;
          product_name: string;
          price_type: PriceType;
          unit_price: number;
          quantity: number;
          line_total: number;
        };
        Update: {
          id?: number;
          order_id?: number;
          product_name?: string;
          price_type?: PriceType;
          unit_price?: number;
          quantity?: number;
          line_total?: number;
        };
        Relationships: [];
      };
      expenses: {
        Row: {
          id: number;
          title: string;
          amount: number;
          category: string;
          expense_date: string;
          created_at: string;
        };
        Insert: {
          id?: number;
          title: string;
          amount: number;
          category: string;
          expense_date?: string;
          created_at?: string;
        };
        Update: {
          id?: number;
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
          id: number;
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
          id?: number;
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
          id?: number;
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
        };
        Insert: {
          id?: number;
          shop_name: string;
          currency_symbol: string;
          token_prefix: string;
          language?: "en" | "ur";
        };
        Update: {
          id?: number;
          shop_name?: string;
          currency_symbol?: string;
          token_prefix?: string;
          language?: "en" | "ur";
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
