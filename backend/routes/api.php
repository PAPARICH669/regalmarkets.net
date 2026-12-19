<?php

use App\Http\Controllers\Admin\AdminAnnouncementController;
use App\Http\Controllers\Admin\AdminDashboardController;
use App\Http\Controllers\Admin\AdminDepositController;
use App\Http\Controllers\Admin\AdminLogController;
use App\Http\Controllers\Admin\AdminMaintenanceController;
use App\Http\Controllers\Admin\AdminMemberController;
use App\Http\Controllers\Admin\AdminReportController;
use App\Http\Controllers\Admin\AdminSettingController;
use App\Http\Controllers\Admin\AdminSponsorRewardController;
use App\Http\Controllers\Admin\AdminWithdrawalController;
use App\Http\Controllers\Api\AccountChangeController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DepositController;
use App\Http\Controllers\Api\LdController;
use App\Http\Controllers\Api\LogController;
use App\Http\Controllers\Api\MiscController;
use App\Http\Controllers\Api\FundController;
use App\Http\Controllers\Api\NetworkController;
use App\Http\Controllers\Api\WithdrawalController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Regal Markets API
|--------------------------------------------------------------------------
*/

// ---- Public -----------------------------------------------------------------
Route::get('/maintenance-status', [MiscController::class, 'maintenanceStatus']);
Route::get('/public-settings', [MiscController::class, 'publicSettings']);
Route::get('/ranks', [MiscController::class, 'ranks']);

Route::middleware('throttle:10,1')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    // Maintenance gating for login is handled inside AuthController@login so that
    // admins can always log in (members are blocked during the window).
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/login/verify-tac', [AuthController::class, 'verifyTac']);
    Route::post('/login/resend-tac', [AuthController::class, 'resendTac']);
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
    Route::post('/reset-password', [AuthController::class, 'resetPassword']);
    Route::post('/verify-email', [AuthController::class, 'verifyEmail']);
    Route::post('/resend-code', [AuthController::class, 'resendCode']);
});

// ---- Authenticated members --------------------------------------------------
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::put('/profile', [MiscController::class, 'updateProfile']);
    Route::put('/profile/password', [MiscController::class, 'changePassword']);
    Route::post('/kyc', [MiscController::class, 'submitKyc']);

    // Member-initiated email / wallet-address change requests (TAC + admin approval).
    Route::get('/account-changes', [AccountChangeController::class, 'index']);
    Route::post('/account-changes', [AccountChangeController::class, 'store']);
    Route::post('/account-changes/verify-tac', [AccountChangeController::class, 'verifyTac']);
    Route::post('/account-changes/resend-tac', [AccountChangeController::class, 'resendTac']);

    // LD (Leader-Distributor) credit transfers — LD WALLET -> member A-WALLET, TAC-gated. is_ld only.
    Route::post('/ld/transfer/init', [LdController::class, 'init']);
    Route::post('/ld/transfer/confirm', [LdController::class, 'confirm']);
    Route::get('/ld/wallet-history', [LdController::class, 'walletHistory']);

    Route::get('/dashboard', [DashboardController::class, 'index']);
    Route::get('/wallet-transactions', [MiscController::class, 'walletTransactions']);

    // Deposits — allowed without KYC (deposit + fund are open; only withdrawal needs KYC)
    Route::get('/deposits', [DepositController::class, 'index']);
    Route::post('/deposits', [DepositController::class, 'store']);

    // Network
    Route::get('/network/tree', [NetworkController::class, 'tree']);
    Route::get('/network/stats', [NetworkController::class, 'stats']);

    // Bonus / ROI logs
    Route::get('/logs/roi', [LogController::class, 'roi']);
    Route::get('/logs/sponsor', [LogController::class, 'sponsor']);
    Route::get('/logs/matching', [LogController::class, 'matching']);

    // Daily report (ROI / sponsor / matching per day + group sales by level)
    Route::get('/reports/daily', [\App\Http\Controllers\Api\ReportController::class, 'daily']);

    Route::get('/announcements', [MiscController::class, 'announcements']);
    Route::get('/leaderboard', [MiscController::class, 'leaderboard']);
    Route::get('/monthly-profit', [MiscController::class, 'monthlyProfit']);
    Route::get('/recent-members', [MiscController::class, 'recentMembers']);
    Route::get('/recent-activity', [MiscController::class, 'recentActivity']);

    // Actions blocked during maintenance + when frozen
    Route::middleware(['not.frozen', 'maintenance'])->group(function () {
        Route::get('/withdrawals/config', [WithdrawalController::class, 'config']);
        Route::get('/withdrawals/coin-rates', [WithdrawalController::class, 'coinRates']);
        Route::get('/withdrawals', [WithdrawalController::class, 'index']);
        Route::post('/withdrawals', [WithdrawalController::class, 'store'])->middleware('kyc');

        Route::get('/fund', [FundController::class, 'index']);
        Route::post('/fund', [FundController::class, 'store']);
    });

    // ---- Member-area STAFF DUTIES (assigned per member: KYC / Change Request) ----
    // Staff are full members; these live in the member area, gated per-permission.
    Route::middleware('perm:can_kyc')->group(function () {
        Route::get('/staff/kyc', [AdminMemberController::class, 'kycList']);
        Route::get('/staff/members/{user}/kyc-document', [AdminMemberController::class, 'kycDocument']);
        Route::get('/staff/members/{user}/kyc-selfie', [AdminMemberController::class, 'kycSelfie']);
        Route::post('/staff/members/{user}/kyc/verify', [AdminMemberController::class, 'verifyKyc']);
        Route::post('/staff/members/{user}/kyc/reject', [AdminMemberController::class, 'rejectKyc']);
    });
    Route::middleware('perm:can_cr')->group(function () {
        Route::get('/staff/change-requests', [AdminMemberController::class, 'changeRequests']);
        Route::post('/staff/change-requests/{changeRequest}/approve', [AdminMemberController::class, 'approveChange']);
        Route::post('/staff/change-requests/{changeRequest}/reject', [AdminMemberController::class, 'rejectChange']);
    });

    // ---- Admin only ---------------------------------------------------------
    Route::middleware('admin')->prefix('admin')->group(function () {
        Route::get('/pending-counts', [AdminMemberController::class, 'pendingCounts']);
        Route::get('/change-requests', [AdminMemberController::class, 'changeRequests']);
        Route::post('/change-requests/{changeRequest}/approve', [AdminMemberController::class, 'approveChange']);
        Route::post('/change-requests/{changeRequest}/reject', [AdminMemberController::class, 'rejectChange']);
        Route::get('/members-summary', [AdminMemberController::class, 'summary']);
        Route::get('/members', [AdminMemberController::class, 'index']);
        Route::get('/members/{user}', [AdminMemberController::class, 'show']);
        Route::get('/members/{user}/contracts', [AdminMemberController::class, 'contracts']);
        Route::post('/members/{user}/contact', [AdminMemberController::class, 'editContact']);
        Route::get('/kyc', [AdminMemberController::class, 'kycList']);
        Route::get('/members/{user}/kyc-document', [AdminMemberController::class, 'kycDocument']);
        Route::get('/members/{user}/kyc-selfie', [AdminMemberController::class, 'kycSelfie']);
        Route::post('/members/{user}/kyc/verify', [AdminMemberController::class, 'verifyKyc']);
        Route::post('/members/{user}/kyc/reject', [AdminMemberController::class, 'rejectKyc']);

        // Full-admin only.
        Route::middleware('admin')->group(function () {
            Route::get('/dashboard', [AdminDashboardController::class, 'index']);

            Route::get('/member-financials', [\App\Http\Controllers\Admin\AdminFinancialController::class, 'index']);
            Route::get('/member-financials/export', [\App\Http\Controllers\Admin\AdminFinancialController::class, 'export']);
            Route::get('/member-financials/{user}', [\App\Http\Controllers\Admin\AdminFinancialController::class, 'show']);

            Route::get('/deposits', [AdminDepositController::class, 'index']);
            Route::post('/deposits/{deposit}/approve', [AdminDepositController::class, 'approve']);
            Route::post('/deposits/{deposit}/reject', [AdminDepositController::class, 'reject']);

            Route::get('/withdrawals', [AdminWithdrawalController::class, 'index']);
            Route::post('/withdrawals/{withdrawal}/approve', [AdminWithdrawalController::class, 'approve']);
            Route::post('/withdrawals/{withdrawal}/reject', [AdminWithdrawalController::class, 'reject']);

            Route::get('/members/{user}/tree', [AdminMemberController::class, 'tree']);
            Route::post('/members/{user}/freeze', [AdminMemberController::class, 'freeze']);
            Route::post('/members/{user}/sponsor', [AdminMemberController::class, 'changeSponsor']);
            Route::post('/members/{user}/adjust-wallet', [AdminMemberController::class, 'adjustWallet']);
            Route::post('/members/{user}/rank', [AdminMemberController::class, 'editRank']);
            Route::post('/members/{user}/matching-rank', [AdminMemberController::class, 'setMatchingRank']);
            Route::post('/members/{user}/reset-password', [AdminMemberController::class, 'resetPassword']);
            Route::post('/members/{user}/verify-email', [AdminMemberController::class, 'verifyEmail']);
            Route::post('/members/{user}/staff', [AdminMemberController::class, 'toggleStaff']);
            Route::post('/members/{user}/can-kyc', [AdminMemberController::class, 'toggleCanKyc']);
            Route::post('/members/{user}/can-cr', [AdminMemberController::class, 'toggleCanCr']);
            Route::post('/members/{user}/ld', [AdminMemberController::class, 'toggleLd']);
            Route::post('/members/{user}/wallet-address', [AdminMemberController::class, 'updateWalletAddress']);
            Route::get('/wallet-adjustments', [AdminMemberController::class, 'walletAdjustments']);

            Route::get('/sponsor-rewards', [AdminSponsorRewardController::class, 'index']);
            Route::post('/sponsor-rewards/generate', [AdminSponsorRewardController::class, 'generate']);
            Route::post('/sponsor-rewards/{sponsorReward}/settle', [AdminSponsorRewardController::class, 'settle']);

            Route::get('/settings', [AdminSettingController::class, 'index']);
            Route::put('/settings', [AdminSettingController::class, 'update']);

            Route::get('/roi/status', [\App\Http\Controllers\Admin\AdminRoiController::class, 'status']);
            Route::post('/roi/run', [\App\Http\Controllers\Admin\AdminRoiController::class, 'run']);
            Route::get('/roi/schedule', [\App\Http\Controllers\Admin\AdminRoiController::class, 'schedule']);
            Route::post('/roi/schedule/regenerate', [\App\Http\Controllers\Admin\AdminRoiController::class, 'regenerate']);

            Route::get('/announcements', [AdminAnnouncementController::class, 'index']);
            Route::post('/announcements', [AdminAnnouncementController::class, 'store']);
            Route::put('/announcements/{announcement}', [AdminAnnouncementController::class, 'update']);
            Route::delete('/announcements/{announcement}', [AdminAnnouncementController::class, 'destroy']);

            Route::get('/maintenance', [AdminMaintenanceController::class, 'status']);
            Route::post('/maintenance/toggle', [AdminMaintenanceController::class, 'toggle']);

            Route::get('/logs/matching', [AdminLogController::class, 'matching']);
            Route::get('/logs/sponsor', [AdminLogController::class, 'sponsor']);
            Route::get('/logs/audit', [AdminLogController::class, 'audit']);

            Route::get('/reports/deposits-monthly', [AdminReportController::class, 'depositsMonthly']);
            Route::get('/reports/group-deposits', [AdminReportController::class, 'groupDeposits']);
            Route::get('/reports/group-deposits-view', [AdminReportController::class, 'groupDepositsView']);
            Route::get('/reports/{type}', [AdminReportController::class, 'export']);
        });
    });
});
