import ApiService from './ApiService';

class TeacherService {
  static async getMyTimetable(academicSessionId: number) {
    return ApiService.get(`timetable/teacher?academic_session_id=${academicSessionId}`, { timeout: 20000 });
  }

  /** Periods this teacher covers as proxy between two dates, and their own periods given to a proxy. */
  static async getMyProxies(from: string, to: string) {
    return ApiService.get(`timetable/proxies/mine?from=${from}&to=${to}`, { timeout: 20000 });
  }

  static async getMyAvailability(academicSessionId: number) {
    return ApiService.get(`timetable/teacher/availability?academic_session_id=${academicSessionId}`, { timeout: 20000 });
  }
}

export default TeacherService;
