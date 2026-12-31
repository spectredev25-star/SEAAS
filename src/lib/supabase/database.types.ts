export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      academic_sessions: {
        Row: {
          created_at: string
          end_date: string
          id: string
          institution_id: string
          is_current: boolean
          name: string
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          institution_id: string
          is_current?: boolean
          name: string
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          institution_id?: string
          is_current?: boolean
          name?: string
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "academic_sessions_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          course_code: string
          course_description: string | null
          course_level: string
          course_title: string
          created_at: string
          credit_units: number
          department_id: string
          id: string
          institution_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_code: string
          course_description?: string | null
          course_level: string
          course_title: string
          created_at?: string
          credit_units: number
          department_id: string
          id?: string
          institution_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          course_code?: string
          course_description?: string | null
          course_level?: string
          course_title?: string
          created_at?: string
          credit_units?: number
          department_id?: string
          id?: string
          institution_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_department_institution_fk"
            columns: ["department_id", "institution_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id", "institution_id"]
          },
        ]
      }
      departments: {
        Row: {
          created_at: string
          id: string
          institution_id: string
          name: string
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          institution_id: string
          name: string
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          institution_id?: string
          name?: string
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "departments_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
      institutions: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      lecturer_assignments: {
        Row: {
          academic_session_id: string
          assigned_by: string
          assignment_status: string
          course_id: string
          created_at: string
          department_id: string
          id: string
          institution_id: string
          lecturer_user_id: string
          semester_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_session_id: string
          assigned_by: string
          assignment_status?: string
          course_id: string
          created_at?: string
          department_id: string
          id?: string
          institution_id: string
          lecturer_user_id: string
          semester_id?: string | null
          updated_at?: string
        }
        Update: {
          academic_session_id?: string
          assigned_by?: string
          assignment_status?: string
          course_id?: string
          created_at?: string
          department_id?: string
          id?: string
          institution_id?: string
          lecturer_user_id?: string
          semester_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lecturer_assignments_course_scope_fk"
            columns: ["course_id", "institution_id", "department_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id", "institution_id", "department_id"]
          },
          {
            foreignKeyName: "lecturer_assignments_department_institution_fk"
            columns: ["department_id", "institution_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id", "institution_id"]
          },
          {
            foreignKeyName: "lecturer_assignments_semester_scope_fk"
            columns: ["semester_id", "academic_session_id", "institution_id"]
            isOneToOne: false
            referencedRelation: "semesters"
            referencedColumns: ["id", "academic_session_id", "institution_id"]
          },
          {
            foreignKeyName: "lecturer_assignments_session_scope_fk"
            columns: ["academic_session_id", "institution_id"]
            isOneToOne: false
            referencedRelation: "academic_sessions"
            referencedColumns: ["id", "institution_id"]
          },
        ]
      }
      permissions: {
        Row: {
          code: string
          created_at: string
          description: string
          id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description: string
          id?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_status: string
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          account_status?: string
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          created_at: string
          permission_id: string
          role_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          permission_id: string
          role_id: string
        }
        Update: {
          created_at?: string
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          code: string
          created_at: string
          description: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string
          id?: string
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      semesters: {
        Row: {
          academic_session_id: string
          created_at: string
          end_date: string
          id: string
          institution_id: string
          name: string
          semester_number: number | null
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_session_id: string
          created_at?: string
          end_date: string
          id?: string
          institution_id: string
          name: string
          semester_number?: number | null
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          academic_session_id?: string
          created_at?: string
          end_date?: string
          id?: string
          institution_id?: string
          name?: string
          semester_number?: number | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "semesters_session_fk"
            columns: ["academic_session_id", "institution_id"]
            isOneToOne: false
            referencedRelation: "academic_sessions"
            referencedColumns: ["id", "institution_id"]
          },
        ]
      }
      students: {
        Row: {
          admission_year: number
          created_at: string
          current_level: string
          department_id: string
          first_name: string
          gender: string | null
          id: string
          institution_id: string
          last_name: string
          matric_number: string
          middle_name: string | null
          photo_path: string | null
          programme: string
          student_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admission_year: number
          created_at?: string
          current_level: string
          department_id: string
          first_name: string
          gender?: string | null
          id?: string
          institution_id: string
          last_name: string
          matric_number: string
          middle_name?: string | null
          photo_path?: string | null
          programme: string
          student_status?: string
          updated_at?: string
        }
        Update: {
          admission_year?: number
          created_at?: string
          current_level?: string
          department_id?: string
          first_name?: string
          gender?: string | null
          id?: string
          institution_id?: string
          last_name?: string
          matric_number?: string
          middle_name?: string | null
          photo_path?: string | null
          programme?: string
          student_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_department_institution_fk"
            columns: ["department_id", "institution_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id", "institution_id"]
          },
        ]
      }
      user_memberships: {
        Row: {
          created_at: string
          department_id: string | null
          id: string
          institution_id: string | null
          membership_status: string
          role_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department_id?: string | null
          id?: string
          institution_id?: string | null
          membership_status?: string
          role_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          department_id?: string | null
          id?: string
          institution_id?: string | null
          membership_status?: string
          role_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membership_department_matches_institution"
            columns: ["department_id", "institution_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id", "institution_id"]
          },
          {
            foreignKeyName: "user_memberships_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_memberships_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }

      course_registrations: {
        Row: {
          id: string; institution_id: string; department_id: string; student_id: string;
          course_id: string; academic_session_id: string; semester_id: string; status: string;
          status_reason: string | null; import_batch_id: string | null; created_by: string;
          updated_by: string; created_at: string; updated_at: string;
        }
        Insert: {
          id?: string; institution_id: string; department_id: string; student_id: string;
          course_id: string; academic_session_id: string; semester_id: string; status?: string;
          status_reason?: string | null; import_batch_id?: string | null; created_by: string;
          updated_by: string; created_at?: string; updated_at?: string;
        }
        Update: {
          id?: string; institution_id?: string; department_id?: string; student_id?: string;
          course_id?: string; academic_session_id?: string; semester_id?: string; status?: string;
          status_reason?: string | null; import_batch_id?: string | null; created_by?: string;
          updated_by?: string; created_at?: string; updated_at?: string;
        }
        Relationships: []
      }
      import_approvals: {
        Row: { id: string; batch_id: string; approved_by: string; decision: string; decision_reason: string | null; created_at: string }
        Insert: { id?: string; batch_id: string; approved_by: string; decision: string; decision_reason?: string | null; created_at?: string }
        Update: { id?: string; batch_id?: string; approved_by?: string; decision?: string; decision_reason?: string | null; created_at?: string }
        Relationships: []
      }
      import_batch_rows: {
        Row: {
          id: string; batch_id: string; row_number: number; raw_data: Json; mapped_data: Json | null;
          validation_errors: Json; row_status: string; target_record_id: string | null;
          created_at: string; updated_at: string;
        }
        Insert: {
          id?: string; batch_id: string; row_number: number; raw_data: Json; mapped_data?: Json | null;
          validation_errors?: Json; row_status?: string; target_record_id?: string | null;
          created_at?: string; updated_at?: string;
        }
        Update: {
          id?: string; batch_id?: string; row_number?: number; raw_data?: Json; mapped_data?: Json | null;
          validation_errors?: Json; row_status?: string; target_record_id?: string | null;
          created_at?: string; updated_at?: string;
        }
        Relationships: []
      }
      import_batches: {
        Row: {
          id: string; institution_id: string; department_id: string; import_type: string;
          source_filename: string; source_sha256: string; status: string; uploaded_by: string;
          approved_by: string | null; approved_at: string | null; import_options: Json;
          total_rows: number; valid_rows: number; invalid_rows: number; duplicate_rows: number;
          created_rows: number; updated_rows: number; skipped_rows: number; rejected_rows: number;
          created_at: string; updated_at: string; source_file_deleted_at: string | null;
        }
        Insert: {
          id?: string; institution_id: string; department_id: string; import_type: string;
          source_filename: string; source_sha256: string; status?: string; uploaded_by: string;
          approved_by?: string | null; approved_at?: string | null; import_options?: Json;
          total_rows?: number; valid_rows?: number; invalid_rows?: number; duplicate_rows?: number;
          created_rows?: number; updated_rows?: number; skipped_rows?: number; rejected_rows?: number;
          created_at?: string; updated_at?: string; source_file_deleted_at?: string | null;
        }
        Update: {
          id?: string; institution_id?: string; department_id?: string; import_type?: string;
          source_filename?: string; source_sha256?: string; status?: string; uploaded_by?: string;
          approved_by?: string | null; approved_at?: string | null; import_options?: Json;
          total_rows?: number; valid_rows?: number; invalid_rows?: number; duplicate_rows?: number;
          created_rows?: number; updated_rows?: number; skipped_rows?: number; rejected_rows?: number;
          created_at?: string; updated_at?: string; source_file_deleted_at?: string | null;
        }
        Relationships: []
      }
      import_mapping_templates: {
        Row: {
          id: string; institution_id: string; department_id: string; import_type: string;
          template_name: string; column_mapping: Json; created_by: string; created_at: string; updated_at: string;
        }
        Insert: {
          id?: string; institution_id: string; department_id: string; import_type: string;
          template_name: string; column_mapping: Json; created_by: string; created_at?: string; updated_at?: string;
        }
        Update: {
          id?: string; institution_id?: string; department_id?: string; import_type?: string;
          template_name?: string; column_mapping?: Json; created_by?: string; created_at?: string; updated_at?: string;
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      list_assignable_lecturers: {
        Args: { target_department_id?: string; target_institution_id: string }
        Returns: {
          department_id: string
          email: string
          full_name: string
          user_id: string
        }[]
      }
      search_courses: {
        Args: {
          department_filter?: string
          page_number?: number
          page_size?: number
          search_field?: string
          search_term?: string
        }
        Returns: {
          course_code: string
          course_level: string
          course_title: string
          credit_units: number
          department_id: string
          id: string
          institution_id: string
          status: string
          total_count: number
        }[]
      }
      search_students: {
        Args: {
          department_filter?: string
          level_filter?: string
          page_number?: number
          page_size?: number
          search_field?: string
          search_term?: string
          status_filter?: string
        }
        Returns: {
          admission_year: number
          current_level: string
          department_id: string
          first_name: string
          id: string
          institution_id: string
          last_name: string
          matric_number: string
          middle_name: string
          programme: string
          student_status: string
          total_count: number
        }[]
      }

      commit_import_batch: {
        Args: { target_batch_id: string }
        Returns: {
          id: string; institution_id: string; department_id: string; import_type: string;
          source_filename: string; source_sha256: string; status: string; uploaded_by: string;
          approved_by: string | null; approved_at: string | null; import_options: Json;
          total_rows: number; valid_rows: number; invalid_rows: number; duplicate_rows: number;
          created_rows: number; updated_rows: number; skipped_rows: number; rejected_rows: number;
          created_at: string; updated_at: string;
        }
      }
      decide_import_batch: {
        Args: { target_batch_id: string; target_decision: string; target_reason?: string | null }
        Returns: {
          id: string; institution_id: string; department_id: string; import_type: string;
          source_filename: string; source_sha256: string; status: string; uploaded_by: string;
          approved_by: string | null; approved_at: string | null; import_options: Json;
          total_rows: number; valid_rows: number; invalid_rows: number; duplicate_rows: number;
          created_rows: number; updated_rows: number; skipped_rows: number; rejected_rows: number;
          created_at: string; updated_at: string;
        }
      }
      transition_import_batch: {
        Args: { target_batch_id: string; target_status: string; target_total?: number; target_valid?: number; target_invalid?: number; target_duplicates?: number }
        Returns: {
          id: string; institution_id: string; department_id: string; import_type: string;
          source_filename: string; source_sha256: string; status: string; uploaded_by: string;
          approved_by: string | null; approved_at: string | null; import_options: Json;
          total_rows: number; valid_rows: number; invalid_rows: number; duplicate_rows: number;
          created_rows: number; updated_rows: number; skipped_rows: number; rejected_rows: number;
          created_at: string; updated_at: string;
        }
      }
      validate_import_batch_row: {
        Args: { target_batch_id: string; target_row_id: string; target_mapped_data: Json }
        Returns: {
          id: string; batch_id: string; row_number: number; raw_data: Json; mapped_data: Json | null;
          validation_errors: Json; row_status: string; target_record_id: string | null;
          created_at: string; updated_at: string;
        }
      }

      stage_import_batch_rows: {
        Args: { target_batch_id: string; target_rows: Json }
        Returns: number
      }
      validate_import_batch_rows: {
        Args: { target_batch_id: string; target_rows: Json }
        Returns: number
      }

      search_course_registrations: {
        Args: {
          target_institution_id: string; target_department_id: string; target_search?: string | null;
          target_session_id?: string | null; target_semester_id?: string | null; target_status?: string | null;
          target_limit?: number; target_offset?: number;
        }
        Returns: {
          registration_id: string; student_id: string; matric_number: string; student_name: string;
          course_id: string; course_code: string; course_title: string; academic_session_id: string;
          academic_session_name: string; semester_id: string; semester_name: string; status: string;
          status_reason: string | null; updated_at: string;
        }[]
      }

      get_import_audit_history: {
        Args: { target_batch_id: string; target_limit?: number; target_offset?: number }
        Returns: {
          audit_id: string; action: string; entity: string; record_id: string; actor_id: string;
          actor_name: string; created_at: string; changed_fields: string[]; status_change: string | null;
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
