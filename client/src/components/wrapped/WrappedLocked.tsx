/** What a Wrapped link shows before the show is released. Gives nothing away. */
const WrappedLocked = ({ onExit }: { onExit?: () => void }) => (
  <div className="wr-root wr-notice">
    <h1 className="wr-shout">Not yet</h1>
    <p className="wr-say" role="status">
      This Wrapped isn’t out. Keep the page open and it’ll start when it is.
    </p>
    {onExit && (
      <div className="wr-actions">
        <button type="button" className="wr-button" onClick={onExit}>
          Back to the app
        </button>
      </div>
    )}
  </div>
);

export default WrappedLocked;
