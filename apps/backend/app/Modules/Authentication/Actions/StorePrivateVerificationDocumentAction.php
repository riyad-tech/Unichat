<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Actions;

use App\Models\User;
use App\Modules\Files\Models\FileAccessPermission;
use App\Modules\Files\Models\FileObject;
use App\Modules\Membership\Models\VerificationRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

final class StorePrivateVerificationDocumentAction
{
    public function execute(
        User $uploader,
        VerificationRequest $verificationRequest,
        UploadedFile $file,
    ): FileObject {
        $disk = (string) config('unichat.auth.verification_disk', 'local');
        $extension = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'bin');
        $storageKey = sprintf(
            'universities/%s/verification/%s.%s',
            $verificationRequest->university_id,
            Str::ulid(),
            $extension,
        );

        $contents = $file->get();
        $checksum = hash('sha256', $contents);

        Storage::disk($disk)->put($storageKey, $contents, ['visibility' => 'private']);

        $fileObject = FileObject::create([
            'university_id' => $verificationRequest->university_id,
            'uploaded_by_user_id' => $uploader->id,
            'disk' => $disk,
            'storage_key' => $storageKey,
            'original_name' => basename($file->getClientOriginalName()),
            'mime_type' => (string) ($file->getMimeType() ?: 'application/octet-stream'),
            'size_bytes' => (int) $file->getSize(),
            'checksum_sha256' => $checksum,
            'visibility' => 'private',
            'scan_status' => 'pending',
            'metadata_json' => [
                'purpose' => 'verification_id_card',
                'verification_request_id' => $verificationRequest->id,
            ],
        ]);

        FileAccessPermission::create([
            'file_object_id' => $fileObject->id,
            'university_id' => $verificationRequest->university_id,
            'grantee_type' => 'user',
            'grantee_id' => $uploader->id,
            'access_level' => 'view',
            'granted_by_user_id' => $uploader->id,
        ]);

        $verificationRequest->update([
            'evidence_file_id' => $fileObject->id,
        ]);

        return $fileObject;
    }
}
