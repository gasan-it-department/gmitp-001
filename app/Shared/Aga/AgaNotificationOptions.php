<?php

namespace App\Shared\Aga;

class AgaNotificationOptions
{
    public static function get(): array
    {
        $settings = config('services.aga_notifications', []);
        $url = $settings['url'] ?? '';

        return [
            'available' => (bool) ($settings['enabled'] ?? false)
                && is_string($url) && filter_var($url, FILTER_VALIDATE_URL) && parse_url($url, PHP_URL_SCHEME) === 'https'
                && is_string($settings['secret'] ?? null) && trim($settings['secret']) !== ''
                && in_array($settings['schema'] ?? 'test', ['test', 'app_main_schema'], true),
            'schema' => ($settings['schema'] ?? 'test') === 'app_main_schema' ? 'app_main_schema' : 'test',
        ];
    }
}
