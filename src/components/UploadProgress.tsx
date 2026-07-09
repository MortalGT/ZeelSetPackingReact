/**
 * Progress bar shown while payload groups are uploaded sequentially.
 */
import { Box, LinearProgress, Typography } from '@mui/material';

interface UploadProgressProps {
  current: number;
  total: number;
}

export default function UploadProgress({ current, total }: UploadProgressProps) {
  const percent = total === 0 ? 0 : Math.round((current / total) * 100);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography variant="body2" color="text.secondary">
          Uploading group {Math.min(current + 1, total)} of {total}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {percent}%
        </Typography>
      </Box>
      <LinearProgress variant="determinate" value={percent} sx={{ height: 8, borderRadius: 4 }} />
    </Box>
  );
}
