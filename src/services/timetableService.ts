import { createAsyncThunk } from "@reduxjs/toolkit";
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import ApiService from "./ApiService";
import { setSchoolCredential } from "@/redux/slices/schoolSlice";
import baseUrl from "@/utils/base-urls";
import { ClassDayConfigForTimeTable, labConfig, PeriodsConfig, SchoolSubject, SubjectDivisionMaster, SubjectDivisionStaffMaster, TimeTableConfigForSchool, TypeForCretePeriodsConfigForADay, TypeForUpdatePeriodsConfigForADay, WeeklyTimeTableForDivision, TypeForUpdatePeriodsConfigForAWeek } from "@/types/subjects";

/** A term of an academic session for a class; version info is present when a division was asked for. */
export type AcademicTerm = {
    id: number
    term_number: number
    name: string
    start_date: string
    end_date: string
    is_current: boolean
    version_id: number | null
    has_timetable: boolean
    is_active: boolean
}

export const TimeTableApi = createApi({
    reducerPath: 'timeTableApi',
    tagTypes: ['TimeTableConfig', 'PeriodsConfig', 'LabConfig', 'TimetableVersions', 'Terms'],
    baseQuery: fetchBaseQuery({
        baseUrl: `${baseUrl.serverUrl}api/v1/`,
        prepareHeaders: (headers, { getState }) => {
            headers.set("Authorization", `Bearer ${localStorage.getItem('access_token')}`)
            return headers
        },
    }),
    endpoints: (builder) => ({
        getTimeTableConfigForSchool: builder.query<TimeTableConfigForSchool, { academic_session_id: number }>({
            query: ({ academic_session_id }) => ({
                url: `/timetable/config/${academic_session_id}`,
                method: "GET",
            }),
            providesTags: ['TimeTableConfig'],
        }),
        createTimeTableConfig: builder.mutation<TimeTableConfigForSchool, { payload: Omit<TimeTableConfigForSchool, 'id' | 'lab_config' | 'class_day_config'> }>({
            query: ({ payload }) => ({
                url: `/timetable/config`,
                method: "POST",
                body: payload
            }),
            invalidatesTags: ['TimeTableConfig'],
        }),
        updateTimeTableConfig: builder.mutation<TimeTableConfigForSchool, { config_id: number, payload: Partial<Omit<TimeTableConfigForSchool, 'lab_config' | 'class_day_config'>> }>({
            query: ({ payload, config_id }) => ({
                url: `/timetable/config/${config_id}`,
                method: "PUT",
                body: payload
            }),
            invalidatesTags: ['TimeTableConfig'],
        }),
        createLabConfig: builder.mutation<labConfig, { payload: { school_timetable_config_id: number, labs: Omit<labConfig, 'id' | 'school_timetable_config_id'>[] } }>({
            query: ({ payload }) => ({
                url: `/timetable/config/lab`,
                method: "POST",
                body: payload
            }),
            invalidatesTags: ['LabConfig', 'TimeTableConfig'],
        }),

        updateLabConfig: builder.mutation<labConfig, { lab_id: number, payload: Partial<Omit<labConfig, 'school_timetable_config_id'>> }>({
            query: ({ payload, lab_id }) => ({
                url: `/timetable/config/lab/${lab_id}`,
                method: "PUT",
                body: payload
            }),
            invalidatesTags: ['LabConfig', 'TimeTableConfig'],
        }),

        deleteLab: builder.mutation<{ message: string }, { lab_id: number }>({
            query: ({ lab_id }) => ({
                url: `/timetable/config/lab/${lab_id}`,
                method: "DELETE",
            }),
            invalidatesTags: ['LabConfig', 'TimeTableConfig'],
        }),

        createDayWiseTimeTableConfigForClass: builder.mutation<ClassDayConfigForTimeTable, { payload: Omit<ClassDayConfigForTimeTable, 'id' | 'period_config'> }>({
            query: ({ payload }) => ({
                url: `/timetable/config/class/day`,
                method: "POST",
                body: payload
            }),
            invalidatesTags: ['TimeTableConfig'],
        }),

        updateDayWiseTimeTableConfigForClass: builder.mutation<ClassDayConfigForTimeTable, { class_id: number, class_day_config_id: number, payload: Partial<Omit<ClassDayConfigForTimeTable, 'id' | 'school_timetable_config_id' | 'class_id' | 'day' | 'period_config'>> }>({
            query: ({ payload, class_day_config_id, class_id }) => ({
                url: `/timetable/config/class/day/${class_id}/${class_day_config_id}`,
                method: "PUT",
                body: payload
            }),
            invalidatesTags: ['TimeTableConfig'],
        }),
        
        deleteDayWiseTimeTableConfigForClass: builder.mutation<any, { id: number }>({
            query: ({ id }) => ({
                url: `/timetable/config/class/day/${id}`,
                method: "DELETE",
            }),
            invalidatesTags: ['TimeTableConfig'],
        }),

        fetchTimeTableConfigForDivision: builder.query<TimeTableConfigForSchool, { academic_session_id: number, division_id: number, term_id?: number | null }>({
            query: ({ academic_session_id, division_id, term_id }) => ({
                url: `/timetable/${division_id}?academic_session=${academic_session_id}${term_id ? `&term_id=${term_id}` : ''}`,
                method: "GET",
            }),
            providesTags: ['PeriodsConfig', 'TimeTableConfig'],
        }),

        createDayWiseTimeTableForDivison: builder.mutation<PeriodsConfig[], { payload: TypeForCretePeriodsConfigForADay }>({
            query: ({ payload }) => ({
                url: `/timetable/config/period`,
                method: "POST",
                body: payload
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig', 'TimetableVersions'],
        }),

        updateDayWiseTimeTableForDivison: builder.mutation<PeriodsConfig[], { payload: TypeForUpdatePeriodsConfigForADay }>({
            query: ({ payload }) => ({
                url: `/timetable/config/period`,
                method: "PUT",
                body: payload
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig', 'TimetableVersions'],
        }),

        updateWeekWiseTimeTableForDivision: builder.mutation<PeriodsConfig[], { payload: TypeForUpdatePeriodsConfigForAWeek }>({
            query: ({ payload }) => ({
                url: `/timetable/config/period/week`,
                method: "PUT",
                body: payload
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig', 'TimetableVersions'],
        }),


        makeTermLive: builder.mutation<any, { division_id: number, term_id: number }>({
            query: (body) => ({
                url: `/timetable/terms/make-live`,
                method: "POST",
                body,
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig', 'TimetableVersions', 'Terms'],
        }),

        // Saves the week being edited into a term's own saved timetable (the live timetable is not touched
        // unless that term is the one running today)
        saveTermWeek: builder.mutation<any, { payload: TypeForUpdatePeriodsConfigForAWeek & { term_id: number } }>({
            query: ({ payload }) => ({
                url: `/timetable/term/week`,
                method: "PUT",
                body: payload
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig', 'TimetableVersions', 'Terms'],
        }),

        updateSinglePeriod: builder.mutation<PeriodsConfig, { period_id: number, payload: Partial<PeriodsConfig> }>({
            query: ({ period_id, payload }) => ({
                url: `/timetable/config/period/${period_id}`,
                method: "PUT",
                body: payload
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig', 'TimetableVersions'],
        }),

        deleteSinglePeriod: builder.mutation<{ message: string, id: number }, { period_id: number }>({
            query: ({ period_id }) => ({
                url: `/timetable/config/period/${period_id}`,
                method: "DELETE",
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig', 'TimetableVersions'],
        }),

        deleteDayWiseTimeTableForDivison: builder.mutation<any, { school_timetable_config_id: number, division_id: number }>({
            query: ({ school_timetable_config_id, division_id }) => ({
                url: `/timetable/config/${school_timetable_config_id}/${division_id}`,
                method: "DELETE",
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig'],
        }),
        
        deleteDayWiseTimeTableForAllDivisions: builder.mutation<any, { class_day_config_id: number }>({
            query: ({ class_day_config_id }) => ({
                url: `/timetable/config/period/all/${class_day_config_id}`,
                method: "DELETE",
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig'],
        }),


        verifyPeriodConfigurationForDay: builder.mutation<PeriodsConfig, { payload: Omit<PeriodsConfig, 'id'> & { id?: number } }>({
            query: ({ payload }) => ({
                url: `/timetable/verify/config/period`,
                method: "POST",
                body: payload
            }),
        }),

        autoGenerateTimeTableForWeek: builder.mutation<{ timetable: WeeklyTimeTableForDivision[], message: string },
            {
                division_id: number, academic_session_id: number, configuration: {
                    free_periods_count: number,
                    max_consecutive_periods: number,
                    include_pt_periods: boolean,
                    selected_labs: number[],
                    subject_preferences: {
                        subject_id: number,
                        periods_per_week: number,
                        priority: number
                    }[],
                    // Additional configuration from timetable config
                    max_periods_per_day: number,
                    default_period_duration: number,
                    lab_enabled: boolean,
                    pt_enabled: boolean,
                }
            }>({
                query: ({ division_id, academic_session_id , configuration}) => ({
                    url: `/timetable/auto-generate/${division_id}?academic_session=${academic_session_id}`,
                    method: "POST",
                    body: configuration
                }),
                invalidatesTags: ['PeriodsConfig'],
            }),

        saveTimetableVersion: builder.mutation<any, { payload: { division_id: number, academic_session_id: number, version_name?: string, start_date?: string | null, end_date?: string | null, is_active?: boolean, periods_config?: any[] } }>({
            query: ({ payload }) => ({
                url: `/timetable/version`,
                method: "POST",
                body: payload
            }),
            invalidatesTags: ['TimetableVersions'],
        }),

        getTimetableVersions: builder.query<any, { division_id: number, academic_session_id: number }>({
            query: ({ division_id, academic_session_id }) => ({
                url: `/timetable/version/${division_id}?academic_session=${academic_session_id}`,
                method: "GET",
            }),
            providesTags: ['TimetableVersions'],
        }),

        // one version with its snapshot of periods (the version list leaves the snapshots out)
        getTimetableVersionDetail: builder.query<any, { version_id: number }>({
            query: ({ version_id }) => ({
                url: `/timetable/version/detail/${version_id}`,
                method: "GET",
            }),
            providesTags: ['TimetableVersions'],
        }),

        restoreTimetableVersion: builder.mutation<any, { version_id: number }>({
            query: ({ version_id }) => ({
                url: `/timetable/version/restore/${version_id}`,
                method: "POST",
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig', 'TimetableVersions'],
        }),

        deleteTimetableVersion: builder.mutation<any, { version_id: number }>({
            query: ({ version_id }) => ({
                url: `/timetable/version/${version_id}`,
                method: "DELETE",
            }),
            invalidatesTags: ['TimetableVersions'],
        }),

        getAcademicTerms: builder.query<AcademicTerm[], { class_id: number, academic_session_id: number, division_id?: number }>({
            query: ({ class_id, academic_session_id, division_id }) => ({
                url: `/timetable/terms`,
                method: "GET",
                params: { class_id, academic_session_id, division_id },
            }),
            providesTags: ['Terms'],
        }),

        saveAcademicTerms: builder.mutation<AcademicTerm[], { class_id: number, academic_session_id: number, terms: { name: string, start_date: string, end_date: string }[] }>({
            query: (body) => ({
                url: `/timetable/terms`,
                method: "POST",
                body,
            }),
            invalidatesTags: ['Terms', 'TimetableVersions'],
        }),

        activateAcademicTerm: builder.mutation<any, { division_id: number, term_id: number }>({
            query: (body) => ({
                url: `/timetable/terms/activate`,
                method: "POST",
                body,
            }),
            invalidatesTags: ['PeriodsConfig', 'TimeTableConfig', 'TimetableVersions', 'Terms'],
        }),

    })

})

export const {
    useGetTimeTableConfigForSchoolQuery,
    useCreateTimeTableConfigMutation,
    useCreateLabConfigMutation,
    useCreateDayWiseTimeTableConfigForClassMutation,
    useUpdateDayWiseTimeTableConfigForClassMutation,
    useLazyFetchTimeTableConfigForDivisionQuery,
    useCreateDayWiseTimeTableForDivisonMutation,
    useVerifyPeriodConfigurationForDayMutation,
    useAutoGenerateTimeTableForWeekMutation,
    useUpdateTimeTableConfigMutation,
    useDeleteLabMutation,
    useUpdateLabConfigMutation,
    useUpdateDayWiseTimeTableForDivisonMutation,
    useUpdateWeekWiseTimeTableForDivisionMutation,
    useUpdateSinglePeriodMutation,
    useDeleteSinglePeriodMutation,
    useDeleteDayWiseTimeTableForDivisonMutation,
    useDeleteDayWiseTimeTableForAllDivisionsMutation,
    useDeleteDayWiseTimeTableConfigForClassMutation,
    useSaveTimetableVersionMutation,
    useGetTimetableVersionsQuery,
    useLazyGetTimetableVersionsQuery,
    useLazyGetTimetableVersionDetailQuery,
    useRestoreTimetableVersionMutation,
    useDeleteTimetableVersionMutation,
    useGetAcademicTermsQuery,
    useSaveAcademicTermsMutation,
    useActivateAcademicTermMutation,
    useSaveTermWeekMutation,
    useMakeTermLiveMutation,
} = TimeTableApi;

export type TimetableClassType = "lecture" | "non_lecture"

/**
 * `subjectIds` (division subject ids) prints only those subjects and `classType` only the lectures or the
 * non-lectures; with neither, the full timetable is printed.
 */
export const exportTimetablePDF = async (
  divisionId: number,
  academicSessionId: number,
  termId?: number | null,
  subjectIds: number[] = [],
  classType: TimetableClassType | null = null,
) => {
  const query = `academic_session=${academicSessionId}${termId ? `&term_id=${termId}` : ""}${subjectIds.length ? `&subject_ids=${subjectIds.join(",")}` : ""}${classType ? `&type=${classType}` : ""}`
  return ApiService.get(`/timetable/export/${divisionId}?${query}`, {
    responseType: 'blob',
    timeout: 30000
  });
}
