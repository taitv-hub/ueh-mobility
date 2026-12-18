// Static bilingual UI copy for standalone Account, Trips, and Wallet views.
// Consumed by Codex's src/account-app.js via [data-copy] keys.

export const accountCopy = {
  vi: {
    navStart: 'Chuyến mới',
    navTrips: 'Chuyến đi',
    navWallet: 'Ví',
    logout: 'Đăng xuất',

    docTitleLogin: 'Đăng nhập | Campus Link',
    docTitleTrips: 'Chuyến đi | Campus Link',
    docTitleWallet: 'Ví | Campus Link',

    loginTitle: 'Đăng nhập',
    uehSignInDisabled: 'Đăng nhập UEH chưa khả dụng',
    uehAuthNote: 'Chưa kết nối xác thực UEH.',
    roleLabel: 'Hồ sơ trên thiết bị',
    roleStudent: 'Sinh viên',
    roleStaff: 'Nhân viên',
    continueAction: 'Tiếp tục',
    localStorageNote: 'Hồ sơ chỉ lưu trên thiết bị này.',
    backLanding: 'Trang chủ Campus Link',

    tripsTitle: 'Chuyến đi',
    activeTripHeading: 'Chuyến hiện tại',
    historyHeading: 'Chuyến đã đi',
    suggestionsHeading: 'Gợi ý hành trình',

    walletTitle: 'Ví',
    balanceLabel: 'Số dư',
    amountLabel: 'Số tiền',
    topupAction: 'Thêm số dư',
    noPaymentNote: 'Không phát sinh thanh toán.',
    walletHistoryHeading: 'Lịch sử ví',

    emptyActiveTrip: 'Chưa có chuyến nào đang hoạt động.',
    emptyTrips: 'Chưa có chuyến đi nào được ghi nhận trên thiết bị này.',
    emptyWallet: 'Chưa có biến động ví trên thiết bị này.',
    signedOut: 'Đã xóa hồ sơ trên thiết bị này.',
    profileSaved: 'Đã lưu hồ sơ trên thiết bị này.',
    fundsAdded: 'Đã cập nhật số dư trên thiết bị này.',
  },
  en: {
    navStart: 'New trip',
    navTrips: 'Trips',
    navWallet: 'Wallet',
    logout: 'Sign out',

    docTitleLogin: 'Sign in | Campus Link',
    docTitleTrips: 'Trips | Campus Link',
    docTitleWallet: 'Wallet | Campus Link',

    loginTitle: 'Sign in',
    uehSignInDisabled: 'UEH sign-in unavailable',
    uehAuthNote: 'UEH authentication is not connected.',
    roleLabel: 'Local profile',
    roleStudent: 'Student',
    roleStaff: 'Staff',
    continueAction: 'Continue',
    localStorageNote: 'Profile stored only on this device.',
    backLanding: 'Campus Link home',

    tripsTitle: 'Trips',
    activeTripHeading: 'Current trip',
    historyHeading: 'Completed trips',
    suggestionsHeading: 'Suggested routes',

    walletTitle: 'Wallet',
    balanceLabel: 'Balance',
    amountLabel: 'Amount',
    topupAction: 'Add funds',
    noPaymentNote: 'No payment is made.',
    walletHistoryHeading: 'Wallet activity',

    emptyActiveTrip: 'No active trip right now.',
    emptyTrips: 'No trips recorded on this device yet.',
    emptyWallet: 'No wallet activity recorded on this device yet.',
    signedOut: 'Local profile cleared on this device.',
    profileSaved: 'Profile saved on this device.',
    fundsAdded: 'Balance updated on this device.',
  },
};
