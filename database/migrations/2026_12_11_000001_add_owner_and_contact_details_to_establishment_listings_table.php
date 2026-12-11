<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('establishment_listings', function (Blueprint $table) {
            $table->string('landline', 50)->nullable();
            $table->string('owner_name', 255)->nullable();
            $table->string('contact_person', 255)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('establishment_listings', function (Blueprint $table) {
            $table->dropColumn(['landline', 'owner_name', 'contact_person']);
        });
    }
};
