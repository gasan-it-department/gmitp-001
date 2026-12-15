<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('event_schedules', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('event_id')->constrained('events')->cascadeOnDelete();
            $table->timestamp('starts_at');
            $table->timestamp('ends_at')->nullable();
            $table->boolean('is_all_day')->default(false);
            $table->timestamps();
            $table->unique(['event_id', 'starts_at']);
            $table->index(['starts_at', 'ends_at']);
        });
        DB::table('events')->select('id', 'start_datetime', 'end_datetime')->chunkById(100, function ($events) {
            DB::table('event_schedules')->insert($events->map(fn ($event) => [
                'id' => (string) Str::ulid(), 'event_id' => $event->id, 'starts_at' => $event->start_datetime, 'ends_at' => $event->end_datetime, 'created_at' => now(), 'updated_at' => now(),
            ])->all());
        });
        if (DB::table('events as e')->leftJoin('event_schedules as s', 'e.id', '=', 's.event_id')->whereNull('s.id')->orWhereColumn('s.starts_at', '<>', 'e.start_datetime')->orWhereRaw('COALESCE(s.ends_at,s.starts_at) <> COALESCE(e.end_datetime,e.start_datetime)')->exists()) {
            throw new RuntimeException('Event schedule backfill failed verification.');
        }
        Schema::table('events', fn (Blueprint $table) => $table->timestamp('start_datetime')->nullable()->change());
    }

    public function down(): void
    {
        if (DB::table('event_schedules')->where('is_all_day', true)->exists() || DB::table('event_schedules')->groupBy('event_id')->havingRaw('count(*) > 1')->select('event_id')->exists()) {
            throw new RuntimeException('Rollback would lose multi-session or all-day schedules.');
        }
        DB::table('event_schedules')->eachById(function ($row) {
            DB::table('events')->where('id', $row->event_id)->update(['start_datetime' => $row->starts_at, 'end_datetime' => $row->ends_at]);
        });
        Schema::table('events', fn (Blueprint $table) => $table->timestamp('start_datetime')->nullable(false)->change());
        Schema::drop('event_schedules');
    }
};
