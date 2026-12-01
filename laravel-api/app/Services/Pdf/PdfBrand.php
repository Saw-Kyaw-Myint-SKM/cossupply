<?php

namespace App\Services\Pdf;

/**
 * Builds the brand block shown at the top of printable documents.
 *
 * The logo is embedded as a base64 data URI so mPDF does not depend on a
 * public URL, the document root or the current working directory when it
 * resolves the image. Replacing resources/images/cosupply-logo.png changes
 * the header of every newly rendered quotation and cash receipt.
 */
class PdfBrand
{
    /**
     * Path, relative to the resources directory.
     */
    private const LOGO_PATH = 'images/cosupply-logo.png';

    /**
     * Printed logo height in pixels (1px = 1/96in inside mPDF).
     */
    private const DEFAULT_HEIGHT = 48;

    /**
     * Encoded logo shared by every document rendered in this process.
     */
    private static ?string $dataUri = null;

    /**
     * Build the header image, falling back to the plain company name when the
     * bundled asset is unavailable.
     */
    public function header(string $companyName, int $height = self::DEFAULT_HEIGHT): string
    {
        $path = resource_path(self::LOGO_PATH);
        $size = is_file($path) ? @getimagesize($path) : false;
        $dataUri = $size === false ? null : $this->dataUri($path);

        if ($size === false || $size[0] < 1 || $size[1] < 1 || $dataUri === null) {
            return '<div class="brand">'.$this->e($companyName).'</div>';
        }

        $width = (int) round($height * $size[0] / $size[1]);

        return '<div class="brand-logo-wrap">'
            .'<img src="'.$dataUri.'"'
            .' width="'.$width.'" height="'.$height.'"'
            .' alt="'.$this->e($companyName).'" class="brand-logo">'
            .'</div>';
    }

    /**
     * Encode the logo once per process; mPDF accepts PNG data URIs directly.
     */
    private function dataUri(string $path): ?string
    {
        if (self::$dataUri === null) {
            $contents = @file_get_contents($path);

            self::$dataUri = is_string($contents) && $contents !== ''
                ? 'data:image/png;base64,'.base64_encode($contents)
                : '';
        }

        return self::$dataUri !== '' ? self::$dataUri : null;
    }

    /**
     * Faint, tilted logo used as the background of the item table.
     *
     * The logo is rotated and faded once by GD, then cached as a PNG. The
     * fade is baked into the alpha channel because a CSS background cannot
     * carry opacity, and mPDF paints block backgrounds behind their content.
     */
    public function backgroundDataUri(int $widthPx = 460, int $angle = 22, float $opacity = 0.06): ?string
    {
        $path = $this->tiltedFadedLogo($angle, $opacity, $widthPx);

        if ($path === null) {
            return null;
        }

        $contents = @file_get_contents($path);

        return is_string($contents) && $contents !== ''
            ? 'data:image/png;base64,'.base64_encode($contents)
            : null;
    }

    /**
     * Rotate, fade and downscale the bundled logo into a cached PNG.
     */
    private function tiltedFadedLogo(int $angle, float $opacity, int $widthPx): ?string
    {
        $source = resource_path(self::LOGO_PATH);

        if (! is_file($source) || ! function_exists('imagecreatefrompng')) {
            return null;
        }

        $cacheDir = storage_path('app/mpdf');

        if (! is_dir($cacheDir) && ! @mkdir($cacheDir, 0777, true) && ! is_dir($cacheDir)) {
            return null;
        }

        $cache = $cacheDir.'/watermark-bg-'
            .md5($source.'|'.@filemtime($source).'|'.$angle.'|'.$widthPx.'|'.$opacity).'.png';

        if (is_file($cache)) {
            return $cache;
        }

        $image = @imagecreatefrompng($source);

        if ($image === false) {
            return null;
        }

        imagesavealpha($image, true);

        $transparent = imagecolorallocatealpha($image, 255, 255, 255, 127);
        $rotated = @imagerotate($image, $angle, $transparent);
        imagedestroy($image);

        if ($rotated === false) {
            return null;
        }

        imagealphablending($rotated, false);
        imagesavealpha($rotated, true);

        $width = imagesx($rotated);
        $height = imagesy($rotated);

        for ($x = 0; $x < $width; $x++) {
            for ($y = 0; $y < $height; $y++) {
                $rgba = imagecolorat($rotated, $x, $y);
                $alpha = ($rgba >> 24) & 0x7F;

                if ($alpha >= 127) {
                    continue;
                }

                $faded = 127 - (int) round((127 - $alpha) * $opacity);
                imagesetpixel($rotated, $x, $y, ($rgba & 0xFFFFFF) | ($faded << 24));
            }
        }

        $scaled = imagescale($rotated, $widthPx, -1, IMG_BICUBIC);
        imagedestroy($rotated);

        if ($scaled === false) {
            return null;
        }

        imagealphablending($scaled, false);
        imagesavealpha($scaled, true);

        $written = @imagepng($scaled, $cache);
        imagedestroy($scaled);

        return $written ? $cache : null;
    }

    private function e(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
