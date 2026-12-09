<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('establishment_listings', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('municipal_id')->constrained('municipalities')->cascadeOnDelete();
            $table->string('type', 32);
            $table->string('name');
            $table->text('description')->nullable();
            $table->string('barangay_name')->nullable();
            $table->text('address')->nullable();
            $table->decimal('latitude', 9, 6)->nullable();
            $table->decimal('longitude', 9, 6)->nullable();
            $table->string('contact_number', 50)->nullable();
            $table->string('contact_email')->nullable();
            $table->text('website_url')->nullable();
            $table->text('facebook_url')->nullable();
            $table->text('booking_url')->nullable();
            $table->json('meta')->nullable();
            $table->boolean('is_published')->default(false);
            $table->timestamps();
            $table->softDeletes();
            $table->index(['municipal_id', 'updated_at'], 'establishment_municipal_updated_idx');
            $table->index(['municipal_id', 'is_published', 'type'], 'establishment_municipal_publication_type_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('establishment_listings');
    }
};
