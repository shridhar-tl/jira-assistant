export const EventCategory = {
    Temporary: 'Temporary actions',
    Instance: 'Instance actions',
    DbOperations: 'Db operations',
    GadgetActions: 'Gadget actions',
    UserActions: 'User actions',
    HeaderActions: 'Header actions',
    ClickEvents: 'Click events',
    DialogEvents: 'Popup events',
    DataFetch: 'Data fetch operations',
} as const;

export const SettingsCategory = {
    System: 'SYST',
    General: 'GNRL',
    Advanced: 'ADVN',
    Dashboard: 'DBORD',
    PageSettings: 'PSET',
} as const;

export type SettingsCategoryType = (typeof SettingsCategory)[keyof typeof SettingsCategory];

export const defaultSettings = {
    openTicketsJQL: 'assignee=currentUser() AND resolution=Unresolved and status != Closed',
    jiraUpdatesJQL:
        '(comment ~ currentUser() or summary ~ currentUser() or description ~ currentUser() or assignee = currentUser() ' +
        'or reporter = currentUser()) and updatedDate >= $date$ and (lastViewed is null or lastViewed <= $date$) order by lastViewed',
};

export const sett_page_calendar = {
    viewMode: 'timeGridWeek',
    showWorklogs: true,
    showMeetings: true,
    showInfo: true,
    eventColor: '#478577',
    worklogColor: '#4f46e5',
    infoColor_valid: '#4f8a5f',
    infoColor_less: '#e8c84e',
    infoColor_high: '#b05a5a',
    suggestionColor: '#f59e0b',
};

export const sett_page_reports_UserDayWise = { logFormat: '1', breakupMode: '1', groupMode: '1' };

// Work-schedule defaults. These are the single source of truth: both commonSettings
// below and SettingsService.settingsDefaultValues read them, so no other place may
// hardcode competing work-hour values. Declared before first use.
export const DefaultWorkingDays = [1, 2, 3, 4, 5];
export const DefaultStartOfDay = '10:00';
export const DefaultEndOfDay = '19:00';
export const DefaultMinHours = 8;
export const DefaultMaxHours = 8;

export const commonSettings = {
    [SettingsCategory.General]: {
        dateFormat: 'dd-MMM-yyyy',
        timeFormat: ' hh:mm:ss tt',
        minHours: DefaultMinHours,
        maxHours: DefaultMaxHours,
        startOfDay: DefaultStartOfDay,
        endOfDay: DefaultEndOfDay,
        startOfWeek: 1,
    },
    [SettingsCategory.System]: {
        CurrentUserId: 2,
        skin: 'skin-blue',
    },
    [SettingsCategory.Advanced]: {
        disableDevNotification: true,
        disableJiraUpdates: true,
        enableAnalyticsLogging: false,
        enableExceptionLogging: false,
        ...defaultSettings,
    },
    [SettingsCategory.Dashboard]: {},
    [SettingsCategory.PageSettings]: {
        page_calendar: sett_page_calendar,
        page_reports_UserDayWise: sett_page_reports_UserDayWise,
    },
};

export const dateFormats = [
    'dd-MMM-yyyy',
    'dd/MMM/yyyy',
    'dd-MM-yyyy',
    'dd/MM/yyyy',
    'MM-dd-yyyy',
    'MM/dd/yyyy',
    'yyyy-MM-dd',
    'yyyy/MM/dd',
    'MMM dd, yyyy',
    'ddd, MMM dd, yyyy',
];

export const momentizedDateFormats: Record<string, string> = {
    'dd-MMM-yyyy': 'DD-MMM-YYYY',
    'dd/MMM/yyyy': 'DD/MMM/YYYY',
    'dd-MM-yyyy': 'DD-MM-YYYY',
    'dd/MM/yyyy': 'DD/MM/YYYY',
    'MM-dd-yyyy': 'MM-DD-YYYY',
    'MM/dd/yyyy': 'MM/DD/YYYY',
    'yyyy-MM-dd': 'YYYY-MM-DD',
    'yyyy/MM/dd': 'YYYY/MM/DD',
    'MMM dd, yyyy': 'MMM DD, YYYY',
    'ddd, MMM dd, yyyy': 'ddd, MMM DD, YYYY',
};

export const timeFormats = [' HH:mm:ss', ' hh:mm:ss tt', ' HH.mm.ss', ' hh.mm.ss tt'];

export const TINY_DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
export const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const FULL_DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const defaultJiraFields = ['issuetype', 'summary', 'reporter', 'priority', 'status', 'resolution', 'created', 'updated'];

export const SHORT_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const FULL_MONTH_NAMES = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];
