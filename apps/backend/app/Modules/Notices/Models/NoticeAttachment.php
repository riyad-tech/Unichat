<?php

declare(strict_types=1);

namespace App\Modules\Notices\Models;

use App\Modules\Files\Models\FileObject;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NoticeAttachment extends Model
{
    use BelongsToUniversity, HasUlids;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'notice_id',
        'file_object_id',
        'sort_order',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
        ];
    }

    /** @return BelongsTo<AcademicNotice, $this> */
    public function notice(): BelongsTo
    {
        return $this->belongsTo(AcademicNotice::class, 'notice_id');
    }

    /** @return BelongsTo<FileObject, $this> */
    public function fileObject(): BelongsTo
    {
        return $this->belongsTo(FileObject::class, 'file_object_id');
    }
}
