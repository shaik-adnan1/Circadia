import { Component } from 'react';
import PropTypes from 'prop-types';
import Recovery from '../screens/Recovery.jsx';

/**
 * The router catches render errors inside routes; this catches everything
 * else — the providers, the clock, a bad rehydration. Between the two there is
 * no path to a blank page.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[circadia] uncaught error', error, info);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <Recovery
        title="Something crashed"
        message="Circadia failed to start. Your data is still in this browser — export it before doing anything else."
        detail={`${error.message}\n\n${error.stack || ''}`.trim()}
      />
    );
  }
}

ErrorBoundary.propTypes = {
  children: PropTypes.node,
};
