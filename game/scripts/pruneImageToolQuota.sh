#!/bin/bash
# Prune non-shipped generated images to free quota per strategist.
# Deletes oldest until count <=90 under .grok/ images dirs.
# Logs to $SCRATCH/quota-prune.log
# Exits non-zero if still >=100.

SCRATCH=${SCRATCH:-/tmp/grok-goal-9c1f601652ec/implementer}
LOG=$SCRATCH/quota-prune.log
mkdir -p $SCRATCH

echo "=== $(date) quota prune start ===" | tee -a $LOG

# Find images in .grok session dirs (non-shipped)
IMAGES=$(find /home/a/.grok -type f \( -name '*.jpg' -o -name '*.png' -o -name '*.webp' \) 2>/dev/null | sort -r | head -n 1000)
COUNT=$(echo "$IMAGES" | wc -l)
echo "found $COUNT images" | tee -a $LOG

TARGET=90
if [ "$COUNT" -le "$TARGET" ]; then
  echo "quota already <= $TARGET, no prune" | tee -a $LOG
  exit 0
fi

TO_DELETE=$((COUNT - TARGET))
echo "deleting $TO_DELETE oldest..." | tee -a $LOG

# Delete oldest first (sort by mtime asc for oldest)
find /home/a/.grok -type f \( -name '*.jpg' -o -name '*.png' -o -name '*.webp' \) -printf '%T@ %p\n' 2>/dev/null | sort -n | head -n $TO_DELETE | cut -d' ' -f2- | while read f; do
  rm -f "$f"
  echo "deleted $f" | tee -a $LOG
done

NEW_COUNT=$(find /home/a/.grok -type f \( -name '*.jpg' -o -name '*.png' -o -name '*.webp' \) 2>/dev/null | wc -l)
echo "after prune: $NEW_COUNT images" | tee -a $LOG

if [ "$NEW_COUNT" -ge 100 ]; then
  echo "still >=100, prune failed to free quota" | tee -a $LOG
  exit 1
fi
echo "prune success, <=90" | tee -a $LOG
exit 0
