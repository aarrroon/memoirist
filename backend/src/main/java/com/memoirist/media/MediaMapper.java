package com.memoirist.media;

import com.memoirist.media.dto.MediaResponse;
import com.memoirist.storage.StorageService;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * The only place a {@link Media} row becomes a {@link MediaResponse}, and so the only place that signs a file URL
 * (non-negotiable 5: the database holds object keys, the API shows presigned URLs).
 *
 * <p>It does not know about the seal. <b>The caller decides whether the user may see this media</b>: {@code EntryMapper}
 * never calls it for a sealed entry (D-10), and {@code MediaService} refuses a sealed entry before it maps anything.
 * {@code EntryMapperIsTheOnlyPathTest} fails if another class builds a {@code MediaResponse}.
 *
 * <p>It reads nothing lazy: the entry's id is passed in, so mapping a row costs no query.
 *
 * <p>The smaller copies (D-43) are signed here too, by the same rule: the caller has already decided the user may see
 * the photo, so its copies follow the original. A copy the row doesn't have is {@code null}, never a URL to nothing.
 */
@Component
public class MediaMapper {

    private final StorageService storage;

    public MediaMapper(StorageService storage) {
        this.storage = storage;
    }

    public MediaResponse toResponse(UUID entryId, Media media) {
        return new MediaResponse(
                media.getId(),
                entryId,
                storage.presignGet(media.getObjectKey()),
                media.getMediaType(),
                media.getPurpose(),
                media.getDisplayOrder(),
                media.getFileSizeBytes(),
                media.getUploadedAt(),
                media.getWidth(),
                media.getHeight(),
                signedOrNull(media.getThumbnailKey()),
                signedOrNull(media.getScreenKey()),
                media.getDurationMs());
    }

    /**
     * One URL for a small picture of this photo, such as a list row's 40 px tile (task 4.26): the thumbnail, or the next
     * size up when the photo has none, ending at the original (D-43's fallback, done here because a row carries one URL,
     * not the three a {@link MediaResponse} does). The caller has decided the user may see the photo, as for
     * {@link #toResponse}.
     */
    public String thumbnailUrl(Media media) {
        String key = media.getThumbnailKey() != null
                ? media.getThumbnailKey()
                : media.getScreenKey() != null ? media.getScreenKey() : media.getObjectKey();
        return storage.presignGet(key);
    }

    private String signedOrNull(String objectKey) {
        return objectKey == null ? null : storage.presignGet(objectKey);
    }
}
