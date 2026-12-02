<?php

namespace App\Console;

use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Console\Kernel as ConsoleKernel;

class Kernel extends ConsoleKernel
{
    /**
     * Define the application's command schedule.
     *
     * @param  \Illuminate\Console\Scheduling\Schedule  $schedule
     * @return void
     */
    protected function schedule(Schedule $schedule)
    {
        $tz = config('app.timezone', 'Asia/Kuala_Lumpur');

        // Maintenance window open/close
        $schedule->command('maintenance:sync')->dailyAt('00:00')->timezone($tz);

        // Daily commission runs at 00:05 — inside the maintenance window (opened at
        // 00:00 above), so balances update while there is no member activity. Several
        // same-day catch-up retries follow; roi:run is idempotent (RoiLog guards per
        // package+date, so no double-pay), so a missed exact minute from a server-load
        // spike (as on 2026-12-03) self-heals. withoutOverlapping(10) auto-expires the
        // lock after 10 min so a stalled run never blocks the later retries.
        foreach (['00:05', '00:25', '00:45', '01:05', '01:30', '02:00'] as $roiAt) {
            $schedule->command('roi:run')->dailyAt($roiAt)->timezone($tz)->withoutOverlapping(10);
        }

        // Maintenance window closes at 07:01 (login re-opens) so members return to
        // already-updated balances; ranks recompute shortly after.
        $schedule->command('maintenance:sync')->dailyAt('07:01')->timezone($tz);
        $schedule->command('rank:update')->dailyAt('07:10')->timezone($tz)->withoutOverlapping();

        // On the 1st of each month, generate the previous month's Top-5 Sponsor
        // reward list (pending admin settlement / notification).
        $schedule->command('rewards:top-sponsors')->monthlyOn(1, '07:15')->timezone($tz)->withoutOverlapping();

        // Auto-deposit (Cadangan A): finish off deposits awaiting confirmations.
        // No-op when auto-deposit is disabled, so it is safe to always schedule.
        $schedule->command('deposits:verify-pending')->everyThreeMinutes()->withoutOverlapping();
    }

    /**
     * Register the commands for the application.
     *
     * @return void
     */
    protected function commands()
    {
        $this->load(__DIR__.'/Commands');

        require base_path('routes/console.php');
    }
}
