export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      account_secrets: {
        Row: {
          account_id: string;
          ciphertext: string;
          iv: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          account_id: string;
          ciphertext: string;
          iv: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          account_id?: string;
          ciphertext?: string;
          iv?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "account_secrets_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: true;
            referencedRelation: "ai_accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      activity_log: {
        Row: {
          agent_id: string | null;
          agent_name: string | null;
          chat_id: string | null;
          cost_usd: number;
          created_at: string;
          id: string;
          kind: string;
          meeting_id: string | null;
          summary: string;
          user_id: string;
        };
        Insert: {
          agent_id?: string | null;
          agent_name?: string | null;
          chat_id?: string | null;
          cost_usd?: number;
          created_at?: string;
          id?: string;
          kind: string;
          meeting_id?: string | null;
          summary: string;
          user_id?: string;
        };
        Update: {
          agent_id?: string | null;
          agent_name?: string | null;
          chat_id?: string | null;
          cost_usd?: number;
          created_at?: string;
          id?: string;
          kind?: string;
          meeting_id?: string | null;
          summary?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      agents: {
        Row: {
          account_id: string | null;
          color: string;
          created_at: string;
          id: string;
          instructions: string;
          model: string;
          name: string;
          user_id: string;
        };
        Insert: {
          account_id?: string | null;
          color?: string;
          created_at?: string;
          id?: string;
          instructions?: string;
          model?: string;
          name: string;
          user_id?: string;
        };
        Update: {
          account_id?: string | null;
          color?: string;
          created_at?: string;
          id?: string;
          instructions?: string;
          model?: string;
          name?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agents_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "ai_accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_accounts: {
        Row: {
          base_url: string | null;
          created_at: string;
          extra: Json;
          id: string;
          key_hint: string;
          label: string;
          last_tested_at: string | null;
          provider: string;
          status: string;
          status_detail: string | null;
          user_id: string;
        };
        Insert: {
          base_url?: string | null;
          created_at?: string;
          extra?: Json;
          id?: string;
          key_hint?: string;
          label?: string;
          last_tested_at?: string | null;
          provider: string;
          status?: string;
          status_detail?: string | null;
          user_id?: string;
        };
        Update: {
          base_url?: string | null;
          created_at?: string;
          extra?: Json;
          id?: string;
          key_hint?: string;
          label?: string;
          last_tested_at?: string | null;
          provider?: string;
          status?: string;
          status_detail?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      browser_sessions: {
        Row: {
          account_id: string | null;
          context_id: string | null;
          session_id: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          account_id?: string | null;
          context_id?: string | null;
          session_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          account_id?: string | null;
          context_id?: string | null;
          session_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "browser_sessions_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "ai_accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      browser_tabs: {
        Row: {
          agent_id: string | null;
          created_at: string;
          id: string;
          label: string;
          target_id: string;
          user_id: string;
        };
        Insert: {
          agent_id?: string | null;
          created_at?: string;
          id?: string;
          label?: string;
          target_id: string;
          user_id?: string;
        };
        Update: {
          agent_id?: string | null;
          created_at?: string;
          id?: string;
          label?: string;
          target_id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      chats: {
        Row: {
          agent_ids: string[];
          created_at: string;
          id: string;
          kind: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          agent_ids?: string[];
          created_at?: string;
          id?: string;
          kind?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          agent_ids?: string[];
          created_at?: string;
          id?: string;
          kind?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      meetings: {
        Row: {
          budget_usd: number;
          chat_id: string;
          created_at: string;
          duration_minutes: number;
          ends_at: string;
          id: string;
          permission: string;
          report: Json | null;
          roles: Json;
          spent_usd: number;
          started_at: string;
          status: string;
          stop_reason: string | null;
          topic: string;
          turn_count: number;
          user_id: string;
        };
        Insert: {
          budget_usd?: number;
          chat_id: string;
          created_at?: string;
          duration_minutes?: number;
          ends_at: string;
          id?: string;
          permission?: string;
          report?: Json | null;
          roles?: Json;
          spent_usd?: number;
          started_at?: string;
          status?: string;
          stop_reason?: string | null;
          topic: string;
          turn_count?: number;
          user_id?: string;
        };
        Update: {
          budget_usd?: number;
          chat_id?: string;
          created_at?: string;
          duration_minutes?: number;
          ends_at?: string;
          id?: string;
          permission?: string;
          report?: Json | null;
          roles?: Json;
          spent_usd?: number;
          started_at?: string;
          status?: string;
          stop_reason?: string | null;
          topic?: string;
          turn_count?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meetings_chat_id_fkey";
            columns: ["chat_id"];
            isOneToOne: false;
            referencedRelation: "chats";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          agent_id: string | null;
          agent_name: string | null;
          chat_id: string;
          content: string;
          created_at: string;
          id: string;
          role: string;
          user_id: string;
        };
        Insert: {
          agent_id?: string | null;
          agent_name?: string | null;
          chat_id: string;
          content?: string;
          created_at?: string;
          id?: string;
          role: string;
          user_id?: string;
        };
        Update: {
          agent_id?: string | null;
          agent_name?: string | null;
          chat_id?: string;
          content?: string;
          created_at?: string;
          id?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_chat_id_fkey";
            columns: ["chat_id"];
            isOneToOne: false;
            referencedRelation: "chats";
            referencedColumns: ["id"];
          },
        ];
      };
      tasks: {
        Row: {
          action: Json | null;
          agent_id: string | null;
          chat_id: string | null;
          created_at: string;
          created_by: string;
          detail: string;
          id: string;
          meeting_id: string | null;
          status: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          action?: Json | null;
          agent_id?: string | null;
          chat_id?: string | null;
          created_at?: string;
          created_by?: string;
          detail?: string;
          id?: string;
          meeting_id?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          action?: Json | null;
          agent_id?: string | null;
          chat_id?: string | null;
          created_at?: string;
          created_by?: string;
          detail?: string;
          id?: string;
          meeting_id?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_chat_id_fkey";
            columns: ["chat_id"];
            isOneToOne: false;
            referencedRelation: "chats";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_meeting_id_fkey";
            columns: ["meeting_id"];
            isOneToOne: false;
            referencedRelation: "meetings";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
